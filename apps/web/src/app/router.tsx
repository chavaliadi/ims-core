import { createBrowserRouter } from 'react-router';
import { Layout } from './Layout';
import { RequireAuth } from './RequireAuth';
import { RequireRole } from './RequireRole';
import { ErrorPage } from './ErrorPage';
import { LoginPage } from '../features/auth/pages/LoginPage';
import { DashboardPage } from '../features/dashboard/pages/DashboardPage';
import { DocumentListPage } from '../features/documents/pages/DocumentListPage';
import { UploadPage } from '../features/documents/pages/UploadPage';
import { DocumentDetailPage } from '../features/documents/pages/DocumentDetailPage';
import { InboxPage } from '../features/approvals/pages/InboxPage';
import { RequestDetailPage } from '../features/approvals/pages/RequestDetailPage';
import { NotificationsPage } from '../features/notifications/pages/NotificationsPage';
import { ReportPage } from '../features/reports/pages/ReportPage';
import { MasterDataPage } from '../features/setup/pages/MasterDataPage';
import { UsersPage } from '../features/setup/pages/UsersPage';
import { ApproverMappingPage } from '../features/setup/pages/ApproverMappingPage';

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    element: <RequireAuth />,
    errorElement: <ErrorPage />,
    children: [
      {
        element: <Layout />,
        children: [
          { path: '/', element: <DashboardPage /> },
          { path: '/documents', element: <DocumentListPage /> },
          { path: '/documents/upload', element: <UploadPage /> },
          { path: '/documents/:id', element: <DocumentDetailPage /> },
          { path: '/requests/mine', element: <InboxPage mode="mine" /> },
          { path: '/requests/:id', element: <RequestDetailPage /> },
          {
            element: <RequireRole roles={['HOD', 'MR', 'IMS_ADMIN']} />,
            children: [{ path: '/approvals', element: <InboxPage mode="inbox" /> }],
          },
          { path: '/notifications', element: <NotificationsPage /> },
          { path: '/reports/:type', element: <ReportPage /> },
          {
            element: <RequireRole roles={['IMS_ADMIN']} />,
            children: [
              { path: '/setup/master-data', element: <MasterDataPage /> },
              { path: '/setup/iso-clauses', element: <MasterDataPage initialEntity="iso-clauses" /> },
              {
                path: '/setup/iso-clause-sections',
                element: <MasterDataPage initialEntity="iso-clause-sections" />,
              },
              {
                path: '/setup/iso-clause-sub-sections',
                element: <MasterDataPage initialEntity="iso-clause-sub-sections" />,
              },
              { path: '/setup/users', element: <UsersPage /> },
              { path: '/setup/approver-mappings', element: <ApproverMappingPage /> },
            ],
          },
        ],
      },
    ],
  },
  {
    path: '*',
    element: <ErrorPage title="Page Not Found" message="The page you are looking for does not exist." />,
  },
]);
