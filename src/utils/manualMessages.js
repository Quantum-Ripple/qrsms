export function hasManualPlaceholders(...values) {
  return values.some(value => typeof value === 'string' && /\{\{|\}\}|\{%|%\}/.test(value))
}

export const manualPlaceholderMessage = 'Replace template variables with final text. Manual messages do not personalize placeholders yet.'
