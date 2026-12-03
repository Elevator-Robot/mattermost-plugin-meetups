package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func event(title, mode, city string) map[string]any {
	return map[string]any{
		"@type": "Event", "name": title, "url": "https://example.com/event", "startDate": "2026-11-03T18:00:00-06:00",
		"eventAttendanceMode": "https://schema.org/" + mode,
		"location":            map[string]any{"@type": "Place", "name": "Neighborhood Bar", "address": map[string]any{"streetAddress": "123 Main St", "addressLocality": city, "addressRegion": "TX"}},
		"organizer":           map[string]any{"name": "Local Entrepreneurs"},
	}
}
func document(events ...map[string]any) string {
	b, _ := json.Marshal(map[string]any{"@graph": events})
	return `<html><script type="application/ld+json">` + string(b) + `</script></html>`
}

func TestPhysicalLocationPriceAndTime(t *testing.T) {
	good := event("Founder happy hour", "OfflineEventAttendanceMode", "Austin")
	online := event("Online Business Networking", "OnlineEventAttendanceMode", "Austin")
	remote := event("Founder happy hour", "OfflineEventAttendanceMode", "Dallas")
	cancelled := event("Cancelled founder meetup", "OfflineEventAttendanceMode", "Austin")
	cancelled["eventStatus"] = "https://schema.org/EventCancelled"
	results, err := parse(document(good, online, remote, cancelled), Source{Name: "Test"}, "Austin", "TX")
	if err != nil || len(results) != 1 {
		t.Fatalf("unexpected events: %v %v", results, err)
	}
	e := results[0]
	if e.Price != nil {
		t.Fatal("missing price must remain unknown")
	}
	if e.Start != "2026-11-04T00:00:00Z" {
		t.Fatalf("offset/DST not preserved: %s", e.Start)
	}
	if strings.Join(e.Categories, ",") != "mixers,founders" || e.Tech {
		t.Fatalf("wrong classification %+v", e)
	}
	good["offers"] = map[string]any{"price": 0, "priceCurrency": "USD"}
	results, _ = parse(document(good), Source{}, "Austin", "TX")
	if results[0].Price == nil || *results[0].Price != 0 {
		t.Fatal("explicit free price not parsed")
	}
	good["description"] = "Meetup RSVP does not guarantee entry. Buy a ticket."
	results, _ = parse(document(good), Source{}, "Austin", "TX")
	if results[0].Price != nil {
		t.Fatal("free RSVP is not free entry")
	}
	good["url"] = "javascript:alert(1)"
	results, _ = parse(document(good), Source{}, "Austin", "TX")
	if len(results) != 0 {
		t.Fatal("unsafe event URL allowed")
	}
}

func TestSourcesAndValidation(t *testing.T) {
	if len(sources("Austin", "TX")) != 2 || len(sources("Boston", "MA")) != 1 {
		t.Fatal("wrong source selection")
	}
	if !strings.Contains(sources("New York", "NY")[0].URL, "us--ny--new-york") {
		t.Fatal("city not encoded")
	}
	p := &Plugin{}
	for _, tc := range []struct {
		path   string
		auth   bool
		status int
	}{{"/events", false, 401}, {"/events?city=../../secret", true, 400}, {"/events?state=ZZ", true, 400}} {
		r := httptest.NewRequest("GET", tc.path, nil)
		if tc.auth {
			r.Header.Set("Mattermost-User-ID", "user")
		}
		w := httptest.NewRecorder()
		p.ServeHTTP(nil, w, r)
		if w.Code != tc.status {
			t.Fatalf("got %d want %d", w.Code, tc.status)
		}
	}
}

type transport func(*http.Request) (*http.Response, error)

func (f transport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }
func TestStaleCacheAndPastEventFiltering(t *testing.T) {
	old := client
	defer func() { client = old }()
	client = &http.Client{Transport: transport(func(*http.Request) (*http.Response, error) { return nil, fmt.Errorf("offline") })}
	now := time.Now()
	p := &Plugin{cache: map[string]cacheEntry{}}
	for _, source := range sources("Austin", "TX") {
		p.cache[source.URL] = cacheEntry{Checked: now.Add(-time.Hour), LastAttempt: now.Add(-time.Hour), Events: []Event{
			{Title: "Future business mixer", Start: now.Add(time.Hour).UTC().Format(time.RFC3339)},
			{Title: "Past event", Start: now.Add(-time.Hour).UTC().Format(time.RFC3339)},
		}}
	}
	r := httptest.NewRequest("GET", "/events", nil)
	r.Header.Set("Mattermost-User-ID", "user")
	w := httptest.NewRecorder()
	p.ServeHTTP(nil, w, r)
	var result struct {
		Events  []Event
		Sources []Source
	}
	_ = json.Unmarshal(w.Body.Bytes(), &result)
	if w.Code != 200 || len(result.Events) != 1 {
		t.Fatalf("wrong stale results: %s", w.Body.String())
	}
	for _, source := range result.Sources {
		if source.Status != "stale" {
			t.Fatal("must disclose stale data")
		}
	}
}

func TestCachedRequestsDoNotExtendLocationThrottle(t *testing.T) {
	now := time.Now()
	p := &Plugin{cache: map[string]cacheEntry{}, lastRefresh: now.Add(-time.Minute)}
	previous := p.lastRefresh
	for _, source := range sources("Austin", "TX") {
		p.cache[source.URL] = cacheEntry{Checked: now, LastAttempt: now, Events: []Event{}}
	}
	r := httptest.NewRequest("GET", "/events", nil)
	r.Header.Set("Mattermost-User-ID", "user")
	w := httptest.NewRecorder()
	p.ServeHTTP(nil, w, r)
	if w.Code != 200 || !p.lastRefresh.Equal(previous) {
		t.Fatal("cached reads must not throttle other users changing location")
	}
}
