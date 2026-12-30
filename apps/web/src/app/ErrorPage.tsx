import { Link } from 'react-router';

export function ErrorPage({
  title = 'Something went wrong',
  message = 'The page you requested could not be displayed.',
}: {
  title?: string;
  message?: string;
}) {
  return (
    <main className="login-page">
      <section className="login-card">
        <h1>{title}</h1>
        <p className="page-subtitle">{message}</p>
        <Link to="/" className="btn btn-primary">
          Back to Dashboard
        </Link>
      </section>
    </main>
  );
}
