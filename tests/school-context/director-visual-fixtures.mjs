// Synthetic demonstration data. No customer records or remote services.
export const schoolRows = [
  { school_id: 1, school_name: 'Riverside Academy', city: 'Nairobi', county: 'Nairobi', group: { id: 1, name: 'Riverside Schools' } },
  { school_id: 2, school_name: 'Riverside Junior School', city: 'Athi River', county: 'Machakos', group: { id: 1, name: 'Riverside Schools' } },
  { school_id: 3, school_name: 'Greenhill Preparatory', city: 'Thika', county: 'Kiambu', group: null },
].map(s => ({ ...s, assignment_id: s.school_id, revision: 1, role: 'director', account_role: 'director', capability: 'director', workspace: 'director' }))
export const period = { term_id: 1, year_id: 1, year: '2026', name: 'Term 3', start_date: '2026-09-01', end_date: '2026-12-22', source: 'official' }
const values = [
  [482, 54, 12846000, 18600000, 15320000, 1940000, 1640000, 1590000],
  [316, 38, 7640000, 11800000, 8610000, 1320000, 1060000, 890000],
  [205, 26, 5360000, 7920000, 6840000, 920000, 720000, 720000],
]
const money = n => Number(n).toFixed(2)
export function visualReport(ids = [1,2,3], params = new URLSearchParams()) {
  const schools = schoolRows.filter(s => ids.includes(s.school_id)).map(s => {
    const [learners, employment, receipts, invoiced, applied, expenditure, payroll_net, payroll_settled] = values[s.school_id-1]
    const outstanding = invoiced-applied
    return { ...s, period: { ...period, term_id: s.school_id },
      metrics: { learners, employment, receipts: money(receipts), expenditure: money(expenditure), invoice_balance: money(outstanding+215000),
        credit_held: money(54000*s.school_id), payroll_net: money(payroll_net), payroll_settled: money(payroll_settled),
        payroll_outstanding: money(payroll_net-payroll_settled), payroll_cash: money(payroll_settled), payroll_runs: 1,
        present: learners*46, attendance_records: learners*48, attendance_rate: '95.83', released_exams: 2,
        term: { invoiced: money(invoiced), applied: money(applied), outstanding: money(outstanding), rate: (applied/invoiced*100).toFixed(2) } },
      expenses: [{ category: 'Salaries', amount: money(payroll_settled) }, { category: 'Utilities', amount: money((expenditure-payroll_settled)*.4) }, { category: 'Learning materials', amount: money((expenditure-payroll_settled)*.35) }, { category: 'Maintenance', amount: money((expenditure-payroll_settled)*.25) }],
      membership: [{ year_id: 10+s.school_id, year:'2024', start_date:'2024-01-01', end_date:'2024-12-31', learners:learners-67 }, { year_id:20+s.school_id,year:'2025',start_date:'2025-01-01',end_date:'2025-12-31',learners:learners-32 }, {year_id:30+s.school_id,year:'2026',start_date:'2026-01-01',end_date:'2026-12-31',learners:learners+4}],
      academic: { exam_id:s.school_id, exam_name:'End of Term 3 Assessment', start_date:'2026-11-16', released_at:'2026-11-27T08:30:00Z', placement_issues:0,
        grades: [4,5,6].map((g,i)=>({ class_level_id:g, class_level_name:'Grade '+g, subject_count:8,
          stats:{student_count:Math.round(learners/6),class_average:73.4-i*3-s.school_id,highest_average:94.5,lowest_average:35.2,pass_rate:92-i*2},
          level_counts:bands(Math.round(learners/6))})) },
    }
  })
  const keys=['learners','employment','receipts','expenditure','invoice_balance','credit_held','payroll_net','payroll_settled','payroll_outstanding','payroll_cash','present','attendance_records','payroll_runs']
  const totals=Object.fromEntries(keys.map(k=>[k,schools.reduce((n,s)=>n+Number(s.metrics[k]),0)]))
  for(const k of keys.filter(k=>!['learners','employment','present','attendance_records','payroll_runs'].includes(k)))totals[k]=money(totals[k])
  const term=Object.fromEntries(['invoiced','applied','outstanding'].map(k=>[k,money(schools.reduce((n,s)=>n+Number(s.metrics.term[k]),0))]))
  term.rate=(Number(term.applied)/Number(term.invoiced)*100).toFixed(2)
  return { generated_at:'2026-12-21T09:42:00Z', definition_version:'qrsms-institutional-1', account_role:'director', capability:params.get('capability')||'director',
    period:{from:params.get('from')||period.start_date,to:params.get('to')||'2026-12-21',salary_year:params.get('salary_year')||null,salary_month:params.get('salary_month')||null,cash_timezone:'Africa/Nairobi'},
    comparability:{term:true,reason:'',institutional_exam_score:null},totals:{...totals,term,attendance_rate:'95.83'},schools,
    expenses:['Salaries','Utilities','Learning materials','Maintenance'].map(category=>({category,amount:money(schools.reduce((n,s)=>n+Number(s.expenses.find(e=>e.category===category).amount),0))})),
    trend:[['2026-09',.38,.3],['2026-10',.29,.27],['2026-11',.23,.25],['2026-12',.1,.18]].map(([month,r,e])=>({month,receipts:money(Number(totals.receipts)*r),expenditure:money(Number(totals.expenditure)*e)})),
    definitions:{receipts:{label:'Payments received',basis:'Posted payments within receipt dates. Includes unallocated payments.'},term:{label:'Term fees',basis:'School and transport invoices in each selected term. Applied payments may have been received outside the cash dates.'},payroll:{label:'Payroll',basis:'Approved salary runs for the salary period. Confirmed settlement follows those runs, regardless of payment date.'}},
  }
}

function bands(n){
  const labels=['Exceeding Expectation 1','Exceeding Expectation 2','Meeting Expectation 1','Meeting Expectation 2','Approaching Expectation 1','Approaching Expectation 2','Below Expectation 1','Below Expectation 2']
  const codes=['EE1','EE2','ME1','ME2','AE1','AE2','BE1','BE2'], shares=[.12,.18,.25,.22,.1,.06,.04]
  const counts=shares.map(v=>Math.floor(n*v));counts.push(n-counts.reduce((a,b)=>a+b,0))
  return codes.map((level,i)=>({level,label:labels[i],count:counts[i]}))
}
