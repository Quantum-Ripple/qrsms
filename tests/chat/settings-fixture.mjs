// Synthetic server responses for interaction tests; backend tests verify the real renderer and DB.
export function settingsFixture(ui) {
  const definitions = [
    ['payment_received', 'Payment received', 'Payment of KES {{amount}} for {{student_name}} received. Outstanding school fees: KES {{balance}}. Ref: {{receipt_reference}}.', ['amount', 'student_name', 'receipt_reference', 'balance']],
    ['results_published', 'Results published', 'Dear Parent, {{exam_name}} results are now available.', ['exam_name', 'school_name']],
    ['fee_balance_reminder', 'Fee balance reminder', 'Dear {{student_name}}, fee balance KES {{balance}}.', ['student_name', 'balance', 'school_name']],
    ['student_absence', 'Student absence', '{{student_name}} was absent on {{date}}.', ['student_name', 'date', 'school_name']],
  ]
  const values = { amount: '5,000.00', student_name: 'Brian Kamau', receipt_reference: 'PAY-123',
    exam_name: 'End-Term', school_name: 'Example School', balance: '3,500.00', date: '09 Dec 2026' }
  const overrides = new Map()
  const policies = new Map()
  const businessPolicies = new Map()
  const key = type => `${ui.auth.user.school_id}:${type}`
  const preview = body => {
    const message = body.replace(/\{\{(\w+)\}\}/g, (_, variable) => values[variable] ?? `{{${variable}}}`)
    return { message, characters: [...message].length, sms_parts: 1, synthetic: true }
  }
  function row(type) {
    const [message_type, label, default_body, variables] = definitions.find(item => item[0] === type)
    const body = overrides.get(key(type)) ?? default_body
    return { message_type, label, default_body, body, is_custom: overrides.has(key(type)),
      variables: variables.map(name => ({ name, description: 'Synthetic source', required: name !== 'school_name' && !(type === 'payment_received' && name === 'balance') })),
      delivery_connected: true,
      delivery_note: type === 'payment_received' ? 'Used for future payment receipts.' : 'Connected to business notifications; fee reminders are manually initiated in Compose.',
      max_length: 1000, preview: preview(body), validation_error: '' }
  }
  ui.fixture.respond = call => {
    if (call.path === 'class-levels/') return { data: [{ id: 4, name: 'Grade 4', streams: [{ id: 8, name: 'A' }] }, { id: 5, name: 'Grade 5', streams: [{ id: 9, name: 'Blue' }] }] }
    if (call.path === 'streams/') return { data: [{ id: 8, name: 'A' }] }
    if (call.path === 'terms/') return { data: [{ id: 10, name: 'Term 1' }] }
    if (call.path === 'communication-templates/') return { data: { results: definitions.map(item => row(item[0])) } }
    if (call.path.startsWith('communication-templates/')) {
      const type = call.path.split('/')[1]
      if (call.method === 'post') {
        if (call.body.body.includes('{{unknown}}')) return Promise.reject({ response: { status: 400, data: { body: ['Unknown variables: unknown.'] } } })
        return { data: preview(call.body.body) }
      }
      if (call.method === 'put') overrides.set(key(type), call.body.body)
      if (call.method === 'delete') overrides.delete(key(type))
      return { data: row(type) }
    }
    if (call.path === 'payment-communications/') {
      if (call.method === 'patch') policies.set(ui.auth.user.school_id, call.body)
      return { data: { settings: policies.get(ui.auth.user.school_id) || { recipient_policy: '', automatic_sms_enabled: false }, events: [] } }
    }
    if (call.path === 'business-communications/') {
      if (call.method === 'patch') businessPolicies.set(ui.auth.user.school_id, call.body)
      return { data: { settings: businessPolicies.get(ui.auth.user.school_id) || { results_sms_enabled: false, absence_sms_enabled: false }, events: [] } }
    }
    if (call.path === 'wallet/') return { data: { balance: 42, price_per_credit_kes: '0.80', sender_id: 'QRSMS', sender_is_approved: true } }
    if (call.path === 'compose/' && call.body.fee_reminder) return { data: { campaign_id: 12, campaign: { id: 12, recipient_count: 2 } } }
    if (call.path === 'compose/') return { data: { announcement: { id: 3 }, fcm: { status: 'no_devices' } } }
    if (call.path === 'preview/' && call.body.template_type === 'fee_balance_reminder') return { data: {
      sufficient: true, students: 2, recipients: 2, parts_min: 1, parts_max: 2, credits_needed: 3, balance: 42,
      unique_phones: 1, balance_after: 39, audience_summary: 'Selected parents · Outstanding school fees',
      quote_hash: 'a'.repeat(64), balance_scope: 'Term 1 only', skipped_invalid_numbers: 1, skipped_duplicate_numbers: 1,
      skipped_opted_out_numbers: 0, skipped_no_guardians: 0,
      samples: [{ student_name: 'Brian Kamau', message: 'Brian Kamau owes KES 3,500.00.', parts: 1, guardian_destinations: 1 },
        { student_name: 'Mary Kamau', message: 'Mary Kamau owes KES 7,200.00.', parts: 2, guardian_destinations: 1 }],
    } }
    if (call.path === 'preview/') return { data: { sufficient: true, recipients: 1, unique_phones: 1, parts_per_sms: 1, credits_needed: 1, balance: 42, balance_after: 41, quote_hash: 'b'.repeat(64), audience_summary: 'All eligible parents' } }
    if (call.path.startsWith('chat/') || call.path.startsWith('messages/')) return undefined
    return { data: { count: 0, results: [] } }
  }
  return { overrides, policies, businessPolicies, row, preview }
}

export function controlledTimers() {
  let next = 0
  const pending = new Map()
  return {
    setTimeout(fn) { pending.set(++next, fn); return next }, clearTimeout(id) { pending.delete(id) },
    setInterval() { return ++next }, clearInterval() {},
    flush() { const work = [...pending.values()]; pending.clear(); for (const fn of work) fn() },
  }
}
