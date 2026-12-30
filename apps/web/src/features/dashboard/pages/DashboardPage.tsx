import { Spinner } from '../../../components/ui/Spinner';
import { Button } from '../../../components/ui/Button';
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
      <h1 className="sr-only">Dashboard</h1>

      <section className="kpi-grid" aria-label="Document counts">
        <CountCard
          label="Approved Documents"
          ownDivision={summary.approved.ownDivision}
          total={summary.approved.total}
          tone="indigo"
          to="/documents?status=PUBLISHED"
        />
        <CountCard
          label="Under Review Documents"
          ownDivision={summary.underReview.ownDivision}
          total={summary.underReview.total}
          tone="yellow"
          to="/documents?status=UNDER_REVIEW"
        />
        <CountCard
          label="Rejected Approvals"
          ownDivision={summary.rejected.ownDivision}
          total={summary.rejected.total}
          tone="cyan"
          to="/documents?status=REJECTED"
        />
        <CountCard
          label="Deleted Documents"
          ownDivision={summary.deleted.ownDivision}
          total={summary.deleted.total}
          tone="green"
          to="/documents?status=DELETED"
        />
      </section>

      <div className="dashboard-split">
        <section className="dashboard-panel" aria-label="Plant Locations">
          {plantsQuery.isError ? (
            <div className="alert alert-error" role="alert">
              <span>Unable to load plant locations.</span>{' '}
              <Button
                size="sm"
                onClick={() => void plantsQuery.refetch()}
                aria-label="Retry plant locations"
              >
                Retry
              </Button>
            </div>
          ) : (
            <PlantMap plants={plants} />
          )}
          <div className="dashboard-panel-footer">
            <h2 className="dashboard-panel-title">Plant Locations</h2>
          </div>
        </section>

        <section className="dashboard-panel" aria-label="IMS Architecture">
          <ImsPyramid buckets={summary.pyramid} />
          <div className="dashboard-panel-footer">
            <span className="dashboard-panel-caption">Top to Bottom: Increasing Details</span>
            <h2 className="dashboard-panel-title">IMS Architecture</h2>
          </div>
        </section>
      </div>
    </div>
  );
}
