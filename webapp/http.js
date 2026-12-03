export function writeHeaders() {
    const cookie = document.cookie.split('; ').find((value) => value.startsWith('MMCSRF='));
    return {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        ...(cookie ? {'X-CSRF-Token': decodeURIComponent(cookie.slice('MMCSRF='.length))} : {}),
    };
}
