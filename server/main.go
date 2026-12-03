package main

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/mattermost/mattermost/server/public/plugin"
	"golang.org/x/net/html"
)

type Event struct {
	ID         string   `json:"id"`
	Title      string   `json:"title"`
	URL        string   `json:"url"`
	Start      string   `json:"start"`
	Venue      string   `json:"venue"`
	Address    string   `json:"address"`
	Organizer  string   `json:"organizer"`
	Source     string   `json:"source"`
	SourceURL  string   `json:"sourceURL"`
	Categories []string `json:"categories"`
	Tech       bool     `json:"tech"`
	Price      *float64 `json:"price"`
	Currency   string   `json:"currency"`
}
type Source struct {
	Name    string `json:"name"`
	URL     string `json:"url"`
	Status  string `json:"status"`
	Checked string `json:"checked"`
	Count   int    `json:"count"`
}
type cacheEntry struct {
	Events      []Event
	Checked     time.Time
	LastAttempt time.Time
	Err         bool
}
type Plugin struct {
	plugin.MattermostPlugin
	mu          sync.Mutex
	cache       map[string]cacheEntry
	lastRefresh time.Time
}

var client = &http.Client{Timeout: 20 * time.Second, CheckRedirect: func(r *http.Request, via []*http.Request) error {
	if len(via) > 3 || r.URL.Scheme != "https" || (r.URL.Hostname() != "www.meetup.com" && r.URL.Hostname() != "www.localbusinesscalendars.com") {
		return fmt.Errorf("unexpected redirect")
	}
	return nil
}}
var cityPattern = regexp.MustCompile(`^[A-Za-z][A-Za-z .'-]{0,59}$`)
var states = " AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY "
var techPattern = regexp.MustCompile(`(?i)\b(tech|technology|developers?|coding|software|clojure|golang|react|kubernetes|elixir|flutter|hackathon|bitcoin|AI|artificial intelligence)\b`)
var businessPattern = regexp.MustCompile(`(?i)\b(founders?|startups?|entrepreneurs?|business|networking|chamber|owners?|pitch|investors?|mastermind|professionals?|marketing|leadership|sales|bni|bxn|nawbo|woamtec)\b`)
var mixerPattern = regexp.MustCompile(`(?i)\b(mixer|mixers|happy hour|after hours|mingle|networking|coffee|social|soiree|soirée|connections?)\b`)

func attr(n *html.Node, key string) string {
	for _, a := range n.Attr {
		if a.Key == key {
			return a.Val
		}
	}
	return ""
}
func text(n *html.Node) string {
	if n.Type == html.TextNode {
		return n.Data
	}
	var b strings.Builder
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		b.WriteString(text(c))
	}
	return b.String()
}
func walk(n *html.Node, f func(*html.Node)) {
	f(n)
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		walk(c, f)
	}
}
func str(v any) string         { s, _ := v.(string); return strings.TrimSpace(s) }
func obj(v any) map[string]any { m, _ := v.(map[string]any); return m }
func kind(v any, want string) bool {
	if str(v) == want {
		return true
	}
	if list, ok := v.([]any); ok {
		for _, x := range list {
			if str(x) == want {
				return true
			}
		}
	}
	return false
}
func safeURL(s string) string {
	u, e := url.Parse(s)
	if e != nil || u.Host == "" || u.User != nil || (u.Scheme != "https" && u.Scheme != "http") {
		return ""
	}
	return u.String()
}

func sources(city, state string) []Source {
	slug := strings.ToLower(strings.NewReplacer(" ", "-", ".", "", "'", "").Replace(strings.TrimSpace(city)))
	out := []Source{{Name: "Meetup", URL: "https://www.meetup.com/find/us--" + strings.ToLower(state) + "--" + url.PathEscape(slug) + "/business-entrepreneur-networking/"}}
	if state == "TX" && (slug == "austin" || slug == "dallas" || slug == "houston" || slug == "san-antonio") {
		out = append([]Source{{Name: "Local Business Calendars", URL: "https://www.localbusinesscalendars.com/texas/" + slug}}, out...)
	}
	return out
}

func parse(raw string, source Source, city, state string) ([]Event, error) {
	doc, err := html.Parse(strings.NewReader(raw))
	if err != nil {
		return nil, err
	}
	nodes := []map[string]any{}
	var collect func(any)
	collect = func(v any) {
		switch x := v.(type) {
		case []any:
			for _, entry := range x {
				collect(entry)
			}
		case map[string]any:
			if kind(x["@type"], "Event") || strings.HasSuffix(str(x["@type"]), "BusinessEvent") {
				nodes = append(nodes, x)
			}
			for _, key := range []string{"@graph", "itemListElement", "item", "mainEntity"} {
				if child, ok := x[key]; ok {
					collect(child)
				}
			}
		}
	}
	walk(doc, func(n *html.Node) {
		if n.Data == "script" && attr(n, "type") == "application/ld+json" {
			var value any
			if json.Unmarshal([]byte(text(n)), &value) == nil {
				collect(value)
			}
		}
	})
	if len(nodes) == 0 {
		return nil, fmt.Errorf("no structured events available")
	}
	result := []Event{}
	for _, m := range nodes {
		title := str(m["name"])
		link := safeURL(str(m["url"]))
		start, err := time.Parse(time.RFC3339, str(m["startDate"]))
		if title == "" || link == "" || err != nil {
			continue
		}
		status := str(m["eventStatus"])
		if strings.Contains(status, "Cancelled") || strings.Contains(status, "Postponed") {
			continue
		}
		location := obj(m["location"])
		address := obj(location["address"])
		mode := str(m["eventAttendanceMode"])
		if strings.Contains(mode, "OnlineEvent") || kind(location["@type"], "VirtualLocation") || strings.Contains(strings.ToLower(title), "virtual") || strings.Contains(strings.ToLower(title), "online") {
			continue
		}
		venue := str(location["name"])
		street := str(address["streetAddress"])
		if street == "" {
			street = str(location["address"])
		}
		if venue == "" && street == "" {
			continue
		}
		// Search sources may recommend far-away events. Require a matching locality,
		// or an explicit selected-city mention in the published physical address.
		cities := []string{strings.ToLower(city)}
		if strings.EqualFold(city, "Austin") && state == "TX" {
			cities = append(cities, "round rock", "pflugerville", "cedar park", "leander", "georgetown", "lakeway", "bee cave", "west lake hills", "westlake", "dripping springs", "buda", "kyle")
		}
		local := strings.ToLower(str(address["addressLocality"]))
		near := false
		for _, c := range cities {
			if local == c || (local == "" && strings.Contains(strings.ToLower(street), c)) {
				near = true
			}
		}
		if !near {
			continue
		}
		region := strings.ToUpper(str(address["addressRegion"]))
		if len(region) == 2 && region != state {
			continue
		}
		organizer := str(obj(m["organizer"])["name"])
		if organizer == "" {
			organizer = str(m["organizer"])
		}
		description := str(m["description"])
		tech := techPattern.MatchString(title)
		if !businessPattern.MatchString(title+" "+organizer+" "+description) && !tech {
			continue
		}
		categories := []string{}
		if mixerPattern.MatchString(title) {
			categories = append(categories, "mixers")
		}
		if regexp.MustCompile(`(?i)founder|startup|entrepreneur|pitch`).MatchString(title) {
			categories = append(categories, "founders")
		}
		if regexp.MustCompile(`(?i)workshop|business plan|training|learn|lending|projections`).MatchString(title) {
			categories = append(categories, "learning")
		}
		if len(categories) == 0 {
			categories = append(categories, "business")
		}
		var price *float64
		currency := ""
		offers := obj(m["offers"])
		if a, ok := m["offers"].([]any); ok && len(a) == 1 {
			offers = obj(a[0])
		}
		// Never treat a missing price, free RSVP, or an external ticket requirement as free admission.
		if !strings.Contains(strings.ToLower(description), "does not guarantee entry") {
			rawPrice := offers["price"]
			if rawPrice == nil {
				rawPrice = offers["lowPrice"]
			}
			var value float64
			var valid bool
			switch p := rawPrice.(type) {
			case float64:
				value = p
				valid = true
			case string:
				v, e := strconv.ParseFloat(p, 64)
				value = v
				valid = e == nil
			}
			currency = str(offers["priceCurrency"])
			if valid && value >= 0 && currency == "USD" {
				price = &value
			}
		}
		result = append(result, Event{ID: link + "|" + start.UTC().Format(time.RFC3339), Title: title, URL: link, Start: start.UTC().Format(time.RFC3339), Venue: venue, Address: strings.TrimSpace(strings.Join([]string{street, str(address["addressLocality"]), str(address["addressRegion"])}, " ")), Organizer: organizer, Source: source.Name, SourceURL: source.URL, Categories: categories, Tech: tech, Price: price, Currency: currency})
	}
	return result, nil
}

func fetch(source Source, city, state string) ([]Event, error) {
	req, _ := http.NewRequest("GET", source.URL, nil)
	req.Header.Set("User-Agent", "MattermostBusinessMeetups/0.1 (+https://github.com/Elevator-Robot/mattermost-plugin-meetups)")
	r, e := client.Do(req)
	if e != nil {
		return nil, fmt.Errorf("source unavailable")
	}
	defer r.Body.Close()
	if r.StatusCode != 200 {
		return nil, fmt.Errorf("source status %d", r.StatusCode)
	}
	b, e := io.ReadAll(io.LimitReader(r.Body, 5_000_001))
	if e != nil || len(b) > 5_000_000 {
		return nil, fmt.Errorf("source too large or unreadable")
	}
	return parse(string(b), source, city, state)
}

func (p *Plugin) ServeHTTP(_ *plugin.Context, w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if r.Header.Get("Mattermost-User-ID") == "" {
		http.Error(w, `{"error":"Sign in to browse meetups"}`, 401)
		return
	}
	if r.Method != "GET" || r.URL.Path != "/events" {
		http.NotFound(w, r)
		return
	}
	city := strings.Join(strings.Fields(r.URL.Query().Get("city")), " ")
	state := strings.ToUpper(r.URL.Query().Get("state"))
	if city == "" {
		city = "Austin"
	}
	if state == "" {
		state = "TX"
	}
	if !cityPattern.MatchString(city) || len(state) != 2 || !strings.Contains(states, " "+state+" ") {
		http.Error(w, `{"error":"Enter a US city and two-letter state code"}`, 400)
		return
	}
	p.mu.Lock()
	defer p.mu.Unlock()
	if p.cache == nil {
		p.cache = map[string]cacheEntry{}
	}
	now := time.Now()
	all := []Event{}
	statuses := sources(city, state)
	refreshed := false
	seen := map[string]bool{}
	for i, source := range statuses {
		entry := p.cache[source.URL]
		if entry.LastAttempt.IsZero() || now.Sub(entry.LastAttempt) > 30*time.Minute {
			if entry.LastAttempt.IsZero() && !p.lastRefresh.IsZero() && now.Sub(p.lastRefresh) < 2*time.Second {
				w.Header().Set("Retry-After", "3")
				http.Error(w, `{"error":"Please wait a moment before changing locations again."}`, 429)
				return
			}
			// Both sources in a single location refresh are allowed; other locations are throttled.
			events, err := fetch(source, city, state)
			refreshed = true
			entry.LastAttempt = now
			entry.Err = err != nil
			if err == nil {
				entry.Events = events
				entry.Checked = now
			}
			if len(p.cache) >= 64 {
				p.cache = map[string]cacheEntry{}
			}
			p.cache[source.URL] = entry
		}
		statuses[i].Status = "ok"
		statuses[i].Checked = entry.Checked.UTC().Format(time.RFC3339)
		if entry.Err {
			statuses[i].Status = "unavailable"
			if !entry.Checked.IsZero() && now.Sub(entry.Checked) < 6*time.Hour {
				statuses[i].Status = "stale"
			} else {
				continue
			}
		}
		for _, event := range entry.Events {
			start, err := time.Parse(time.RFC3339, event.Start)
			if err != nil || start.Before(now) || start.After(now.AddDate(0, 0, 90)) {
				continue
			}
			key := strings.ToLower(strings.Join(strings.Fields(event.Title), " ")) + "|" + start.UTC().Format(time.RFC3339)
			if seen[key] {
				continue
			}
			seen[key] = true
			all = append(all, event)
			statuses[i].Count++
		}
	}
	if refreshed {
		p.lastRefresh = now
	}
	sort.Slice(all, func(i, j int) bool { return all[i].Start < all[j].Start })
	_ = json.NewEncoder(w).Encode(map[string]any{"events": all, "sources": statuses, "city": city, "state": state})
}
func main() { plugin.ClientMain(&Plugin{}) }
