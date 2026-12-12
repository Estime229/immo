import type { AccountingFormat } from '~/composables/usePdf'
import { accountingFilename, currentMonth, DEFAULT_REVENUE_ACCOUNT, type RevenueAccount } from '~/utils/accountingExport'
import { errorText } from '~/utils/apiErrors'
import { ApiRequestError } from '~/utils/authenticatedFetcher'
import { frDate } from '~/utils/dates'

/**
 * Export comptable du mois du compte connecté (`GET /pdf/accounting`) — espace pro
 * (`/pro/comptabilite`) et admin (`/admin/pdf?vue=export`) partagent cette logique.
 * - `html` : aperçu affiché dans un cadre isolé ;
 * - `csv` / `syscohada` : fichier téléchargé, nommé d'après le mois ;
 * - `pdf` : tâche asynchrone sondée jusqu'à 20 s, puis repli sur l'aperçu HTML.
 */
export function useAccountingExport() {
  const { fetchAccountingReport } = usePdf()
  const pdfDoc = usePdfDocument()
  const pdfFile = useProtectedFile()

  const maxMonth = currentMonth()
  const month = ref(maxMonth)
  const format = ref<AccountingFormat>('html')
  const revenueAccount = ref<RevenueAccount>(DEFAULT_REVENUE_ACCOUNT)
  const busy = ref(false)
  const error = ref('')
  const html = ref('')
  const note = ref('')

  const monthLabel = computed(() => (month.value ? frDate(`${month.value}-01T00:00:00`, { month: 'long', year: 'numeric' }) : ''))
  const pdfReady = computed(() => pdfFile.state.value === 'success' && !!pdfFile.objectUrl.value)

  function reset() {
    error.value = ''
    html.value = ''
    note.value = ''
    pdfFile.release()
    pdfFile.state.value = 'idle'
  }
  watch([month, format, revenueAccount], reset)

  function downloadText(text: string, filename: string, type: string) {
    const url = URL.createObjectURL(new Blob([text], { type }))
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  }

  async function run() {
    if (!month.value) return
    reset()
    busy.value = true
    try {
      if (format.value === 'pdf') {
        const url = `/pdf/accounting?month=${month.value}`
        const res = await pdfDoc.fetchDocument(url, url)
        if (res.mode === 'pdf') {
          await pdfFile.load(res.downloadUrl)
          if (!pdfFile.objectUrl.value) throw new Error(pdfFile.errorMessage.value ?? 'Le PDF n\'a pas pu être récupéré.')
          note.value = `Le PDF de ${monthLabel.value} est prêt.`
        } else if (res.mode === 'html') {
          html.value = res.html
          note.value = 'Le PDF n\'est pas disponible pour le moment : l\'aperçu est affiché à la place. Réessayez plus tard pour obtenir le fichier.'
        } else {
          throw new Error(res.message)
        }
      } else {
        const res = await fetchAccountingReport(month.value, format.value, revenueAccount.value)
        if (format.value === 'html') {
          html.value = res
        } else {
          const filename = accountingFilename(format.value, month.value)
          downloadText(res, filename, 'text/csv;charset=utf-8')
          note.value = `Fichier ${filename} téléchargé.`
        }
      }
    } catch (e: unknown) {
      if (e instanceof ApiRequestError) error.value = errorText(e.mapped, 'L\'export a échoué.')
      else error.value = (e instanceof Error && e.message) || 'L\'export a échoué.'
    } finally {
      busy.value = false
    }
  }

  function openHtmlInTab() {
    window.open(URL.createObjectURL(new Blob([html.value], { type: 'text/html' })), '_blank')
  }

  return { maxMonth, month, format, revenueAccount, busy, error, html, note, monthLabel, pdfReady, pdfFile, run, openHtmlInTab }
}
