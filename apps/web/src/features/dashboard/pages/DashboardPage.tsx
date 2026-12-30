import { Link } from 'react-router';
import { Spinner } from '../../../components/ui/Spinner';
import { useDashboardPlants, useDashboardSummary } from '../hooks';
import { CountCard } from '../components/CountCard';
import { PlantMap } from '../components/PlantMap';
import { ImsPyramid } from '../components/ImsPyramid';

export function DashboardPage() {
  const summaryQuery = useDashboardSummary();
  const plantsQuery = useDashboardPlants();

  if (summaryQuery.isLoading || plantsQuery.isLoading) {
    return <Spinner label="Loading dashboard..." />;
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    return (
      <div className="alert alert-error" role="alert">
        Unable to load dashboard summary. Please refresh the page.
      </div>
    );
  }

  const summary = summaryQuery.data;
  const plants = plantsQuery.data ?? [];

  return (
    <div className="stack">
      <div className="page-header">
        <div className="page-header-meta">
          <h1>Dashboard</h1>
          <p className="page-subtitle">Overview of controlled documents across Shree Cement units</p>
        </div>
        <div className="row-actions">
          <Link to="/documents/upload" className="btn btn-primary">
            Upload Document
          </Link>
        </div>
      </div>

      <section className="kpi-grid" aria-label="Document counts">
        <CountCard
          label="Approved Documents"
          ownDivision={summary.approved.ownDivision}
          total={summary.approved.total}
          tone="success"
          to="/documents?status=PUBLISHED"
        />
        <CountCard
          label="Under Review"
          ownDivision={summary.underReview.ownDivision}
          total={summary.underReview.total}
          tone="warning"
          to="/documents?status=UNDER_REVIEW"
        />
        <CountCard
          label="Rejected"
          ownDivision={summary.rejected.ownDivision}
          total={summary.rejected.total}
          tone="danger"
          to="/documents?status=REJECTED"
        />
        <CountCard
          label="Deleted Documents"
          ownDivision={summary.deleted.ownDivision}
          total={summary.deleted.total}
          tone="neutral"
          to="/documents?status=DELETED"
        />
      </section>

      <div className="dashboard-split">
        <section className="card">
          <div className="card-header">
            <h2>Plant &amp; Unit Overview</h2>
          </div>
          <div className="card-body">
            <PlantMap plants={plants} />
          </div>
        </section>

        <section className="card">
          <div className="card-header">
            <h2>IMS Document Pyramid</h2>
          </div>
          <div className="card-body">
            <ImsPyramid buckets={summary.pyramid} />
          </div>
        </section>
      </div>
    </div>
  );
}
