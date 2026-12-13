import { Link } from 'react-router'
import { formStyles } from '../components/formStyles'

export function NotFoundPage() {
  return (
    <main className={formStyles.page}>
      <h1 className={formStyles.title}>Page not found</h1>
      <Link className="underline" to="/">
        Go to the home page
      </Link>
    </main>
  )
}
