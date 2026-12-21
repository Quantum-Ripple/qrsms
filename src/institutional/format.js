// Display exact server decimal strings. Number conversion is only for chart geometry.
export const money = value => value == null ? 'Unavailable' : 'KES ' + String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
export const number = value => value == null ? 'Unavailable' : String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
export const percentage = value => value == null ? 'Unavailable' : `${value}%`
export const shortDate = value => value ? new Date(value+'T12:00:00').toLocaleDateString('en-KE', { day:'numeric', month:'short', year:'numeric' }) : 'Unavailable'
export const dateRange = (from,to) => `${shortDate(from)} – ${shortDate(to)}`
export const termLabel = period => period?.term_id ? `${period.name} · ${period.year}` : 'Term not configured'
export const clampRate = value => Math.max(0,Math.min(100,Number(value)||0))
export const initials = name => (name||'School').split(/\s+/).slice(0,2).map(s=>s[0]).join('')
