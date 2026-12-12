// The theme reserves vermilion (index.css), so form controls and errors stay in ink.
export const formStyles = {
  page: 'mx-auto w-full max-w-sm px-4 py-10',
  title: 'mb-6 text-2xl font-medium',
  pageTitle: 'mb-4 text-2xl font-medium',
  notice: 'mb-4 rounded border border-ink bg-paper p-3',
  form: 'flex flex-col gap-4',
  field: 'flex flex-col gap-1',
  input: 'w-full rounded border border-muted bg-paper px-3 py-2 aria-invalid:border-2 aria-invalid:border-ink',
  error: 'text-sm font-medium',
  button: 'rounded bg-ink px-4 py-2 font-medium text-cream disabled:opacity-60',
  // A paper surface on the cream of a page or drawer.
  card: 'rounded-lg border border-grey bg-paper p-4',
  secondaryButton:
    'rounded border border-ink bg-paper px-3 py-1 text-sm font-medium text-ink disabled:border-grey disabled:text-off-text',
  footer: 'mt-6 text-muted',
  link: 'text-ink underline',
}
