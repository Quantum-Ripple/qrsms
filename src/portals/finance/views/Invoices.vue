<template>
  <div class="portal-page">

    <div class="portal-toolbar flex flex-wrap gap-4 mb-4 items-center justify-between">

      <div class="flex flex-wrap gap-2 md:gap-4">

        <!-- SEARCH -->
        <input
          v-model="search"
          type="text"
          placeholder="Search student..."
          class="border rounded px-2 md:px-3 py-1 md:py-2 w-48 md:w-64 text-sm md:text-base"
        />


        <!-- CLASS -->
        <select
          v-model="selectedClassLevel"
          class="border rounded px-2 md:px-3 py-1 md:py-2 text-sm md:text-base"
        >

          <option value="">
            All Classes
          </option>

          <option
            v-for="cls in classLevels"
            :key="cls.id"
            :value="cls.name"
          >
            {{ cls.name }}
          </option>

        </select>


        <!-- TERM -->
        <select
          v-model="selectedTerm"
          class="border rounded px-2 md:px-3 py-1 md:py-2 text-sm md:text-base"
        >

          <option value="">
            All Terms
          </option>


          <option
            v-for="term in terms"
            :key="term.id"
                    :value="String(term.id)"
          >
            {{ term.name }}, {{ term.academic_year_name }}
          </option>


        </select>


      </div>



      <button
        @click="goToCreateInvoice"
        class="bg-blue-600 text-white px-3 md:px-4 py-1 md:py-2 rounded hover:bg-blue-700 text-sm md:text-base"
      >
        Generate Invoices
      </button>


    </div>



    <!-- DESKTOP TABLE -->
    <div tabindex="0" role="region" aria-label="Invoices table" class="portal-table-scroll hidden md:block overflow-x-auto bg-white shadow rounded">


      <table class="w-full min-w-[900px] border-collapse text-sm md:text-base">


        <thead class="bg-gray-100 text-left">

          <tr>

            <th class="p-3">
              Student
            </th>

            <th class="p-3">
              Grade
            </th>

            <th class="p-3">
              Term
            </th>

            <th class="p-3">
              Amount Due
            </th>

            <th class="p-3">
              Paid
            </th>

            <th class="p-3">
              Balance
            </th>

            <th class="p-3">
              Status
            </th>

            <th class="p-3 text-right">
              Actions
            </th>

          </tr>

        </thead>



        <tbody>


          <tr
            v-for="invoice in invoices"
            :key="invoice.id"
            class="border-t"
          >


            <td class="p-3">
              <div class="font-medium">{{ invoice.student_name }}</div>
              <div class="text-sm text-gray-500">
                {{ invoice.admission_number || invoice.student_admission_number || invoice.student?.admission_number || '—' }}
              </div>
            </td>


            <td class="p-3">
              {{ invoice.class_level || '-' }}
            </td>


            <td class="p-3">
              {{ invoice.term }}
            </td>


            <td class="p-3">
              {{ Number(invoice.amount_due).toFixed(2) }}
            </td>


            <td class="p-3">
              {{ Number(invoice.amount_paid).toFixed(2) }}
            </td>


            <td class="p-3 font-medium">
                <span v-if="invoice.is_overpaid" class="text-blue-700">
                  +{{ Number(invoice.overpaid_amount).toFixed(2) }} over
                </span>
                <span v-else>
                  {{ Number(invoice.balance_due).toFixed(2) }}
                </span>
              </td>



            <td class="p-3">
              <span class="px-2 py-1 rounded text-sm" :class="statusClass(invoice)">
                {{ statusLabel(invoice) }}
              </span>
            </td>




            <td class="p-3 text-right space-x-3 whitespace-nowrap">
                <router-link class="text-blue-600 hover:underline" :to="{ name: 'InvoiceDetail', params: { id: invoice.id } }">View</router-link>
                
                <button class="text-green-600 hover:underline" @click="openRecordPayment(invoice.id)">
                  Record Payment
                </button>
                <button class="text-blue-600 hover:underline" @click="openPrompt(invoice)">
                  Prompt
                </button>
              </td>


          </tr>



          <tr v-if="invoices.length === 0">

            <td
              colspan="8"
              class="p-6 text-center text-gray-500"
            >

              No invoices found.

            </td>

          </tr>


        </tbody>


      </table>


    </div>




    <!-- MOBILE CARDS -->

    <div class="md:hidden flex flex-col gap-3">


      <div
        v-for="invoice in invoices"
        :key="invoice.id"
        class="bg-white shadow rounded p-3 space-y-2"
      >


        <div class="flex justify-between">
          <div>
            <span class="font-medium">
              {{ invoice.student_name }}
            </span>
            <div class="text-sm text-gray-500 mt-1">
              {{ invoice.admission_number || invoice.student_admission_number || invoice.student?.admission_number || '—' }}
            </div>
          </div>

          <span class="px-2 py-1 rounded text-sm" :class="statusClass(invoice)">
            {{ statusLabel(invoice) }}
          </span>
        </div>

        <div>
          Grade:
          {{ invoice.class_level }}
        </div>


        <div>
          Term:
          {{ invoice.term }}
        </div>


        <div>
          Due:
          {{ Number(invoice.amount_due).toFixed(2) }}
        </div>


        <div>
          Paid:
          {{ Number(invoice.amount_paid).toFixed(2) }}
        </div>



        <div class="flex gap-2">
          <router-link class="text-blue-600 hover:underline" :to="{ name: 'InvoiceDetail', params: { id: invoice.id } }">View</router-link>
          <button class="bg-blue-600 text-white px-3 py-2 rounded flex-1" @click="openRecordPayment(invoice.id)">
            Record Payment
          </button>
          <button class="bg-green-600 text-white px-3 py-2 rounded flex-1" @click="openPrompt(invoice)">
            Prompt
          </button>
        </div>


      </div>



      <div
        v-if="invoices.length === 0"
        class="text-center text-gray-500"
      >
        No invoices found.
      </div>


    </div>





    <!-- PAGINATION -->

    <div
      class="flex justify-center items-center gap-4 mt-6"
    >


      <button
        @click="previous"
        :disabled="!previousPage"
        class="px-4 py-2 rounded bg-gray-200 disabled:opacity-50"
      >
        Previous
      </button>



      <span class="text-sm text-gray-600">

        Total:
        {{ totalCount }}

      </span>



      <button
        @click="next"
        :disabled="!nextPage"
        class="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-50"
      >
        Next
      </button>


    </div>





    <RecordPayment

      v-if="showRecordPaymentModal"

      :invoice-id="selectedInvoiceId"

      @close="closeRecordPayment"

      @paymentRecorded="refreshInvoices"

    />

    <PromptPayment
      v-if="showPromptModal"
      :invoice="selectedPromptInvoice"
      @close="closePrompt"
      @paymentRecorded="refreshInvoices"
    />


  </div>
</template>
<script setup>
import { ref, onMounted, watch } from 'vue'
import { getInvoices } from '../api/fee'
import { useRoute, useRouter } from 'vue-router'
import RecordPayment from '../components/Invoices/RecordPayment.vue'
import { getClassLevels } from '@/api/classes'
import { listTerms } from '../api/term'
import { useAcademicContextStore } from '@/stores/academicContextStore'

import PromptPayment from '../components/Invoices/PromptPayment.vue'





const router = useRouter()
const route = useRoute()
const academicContext = useAcademicContextStore()

// -------------------------
// STATE
// -------------------------

const invoices = ref([])

const search = ref('')
const selectedTerm = ref('')
const selectedClassLevel = ref('')

const showPromptModal = ref(false)
const selectedPromptInvoice = ref(null)

const classLevels = ref([])
const terms = ref([])
let selectedTermOverride = false
let syncingSelectedTermFromGlobal = false


const currentPage = ref(1)
const nextPage = ref(null)
const previousPage = ref(null)
const totalCount = ref(0)


const showRecordPaymentModal = ref(false)
const selectedInvoiceId = ref(null)

const openPrompt = (invoice) => {
  selectedPromptInvoice.value = invoice
  showPromptModal.value = true
}
const closePrompt = () => {
  showPromptModal.value = false
  selectedPromptInvoice.value = null
}

const statusLabel = (invoice) => {
  if (invoice.is_overpaid) return `Overpaid +${Number(invoice.overpaid_amount).toFixed(2)}`
  return invoice.is_fully_paid ? 'Paid' : 'Pending'
}

const statusClass = (invoice) => {
  if (invoice.is_overpaid) return 'bg-blue-100 text-blue-700'
  return invoice.is_fully_paid
    ? 'bg-green-100 text-green-700'
    : 'bg-yellow-100 text-yellow-700'
}
// -------------------------
// LOAD FILTER OPTIONS
// -------------------------

const loadClassLevels = async () => {
  try {
    classLevels.value = await getClassLevels()
  } catch (error) {
    console.error(
      "Failed loading class levels:",
      error
    )
  }
}


const loadTerms = async () => {
  try {
    const response = await listTerms()
    const list = Array.isArray(response) ? response : response?.results || []
    terms.value = list
  } catch (error) {
    console.error(
      "Failed loading terms:",
      error
    )
  }
}


// -------------------------
// FETCH INVOICES
// -------------------------

const refreshInvoices = async () => {

  try {
    const termFilter = selectedTerm.value && !Number.isNaN(Number(selectedTerm.value))
      ? Number(selectedTerm.value)
      : undefined

    const response = await getInvoices({

      page: currentPage.value,

      class_level:
        selectedClassLevel.value || undefined,

      term:
        termFilter,

      student: search.value || undefined,
      student_id: route.query.student || undefined,
    })


    


    /*
      DRF pagination response:

      {
        count:124,
        next:"",
        previous:"",
        results:[]
      }
    */


    invoices.value =
      response.results ?? []


    totalCount.value =
      response.count ?? 0


    nextPage.value =
      response.next ?? null


    previousPage.value =
      response.previous ?? null


  } catch(error){

    console.error(
      "Failed loading invoices:",
      error
    )

    invoices.value = []

  }

}



// -------------------------
// PAGINATION
// -------------------------

const next = () => {

  if(nextPage.value){

    currentPage.value++

  }

}


const previous = () => {

  if(previousPage.value){

    currentPage.value--

  }

}



// -------------------------
// PAYMENT MODAL
// -------------------------

const openRecordPayment = (invoiceId) => {

  selectedInvoiceId.value = invoiceId

  showRecordPaymentModal.value = true

}



const closeRecordPayment = () => {

  showRecordPaymentModal.value = false

  selectedInvoiceId.value = null

}



// -------------------------
// NAVIGATION
// -------------------------

   const goToCreateInvoice = () => router.push({ name: 'FinanceBilling' })

// -------------------------
// LIFECYCLE
// -------------------------

onMounted(async()=>{

  if (!academicContext.loaded && !academicContext.loading) {
    await academicContext.init()
  }

  await loadClassLevels()

  await loadTerms()

  await refreshInvoices()

})



// -------------------------
// WATCHERS
// -------------------------


watch(() => route.query.student, () => { currentPage.value = 1; refreshInvoices() })

// When changing page
watch(
  currentPage,
  ()=>{

    refreshInvoices()

  }
)



watch(
  () => academicContext.selectedTermId,
  (nextTerm) => {
    if (!selectedTermOverride) {
      syncingSelectedTermFromGlobal = true
      selectedTerm.value = nextTerm ? String(nextTerm) : ''
    }
  },
  { immediate: true }
)

watch(selectedTerm, (nextTerm, previousTerm) => {
  if (nextTerm === previousTerm || syncingSelectedTermFromGlobal) {
    syncingSelectedTermFromGlobal = false
    return
  }

  const currentGlobalTerm = academicContext.selectedTermId ? String(academicContext.selectedTermId) : ''
  selectedTermOverride = nextTerm !== currentGlobalTerm
})

// When filtering
watch(
  [
    selectedClassLevel,
    selectedTerm,
    search
  ],

  ()=>{

    currentPage.value = 1

    refreshInvoices()

  }

)



</script>
