import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Preview from './pages/Preview';

const AdminRoot = lazy(() => import('./pages/AdminRoot'));
const Home = lazy(() => import('./pages/Home'));
const OverlaySettings = lazy(() => import('./pages/OverlaySettings'));
const Design = lazy(() => import('./pages/Design'));

export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <Suspense fallback={null}>
            <Home />
          </Suspense>
        }
      />
      <Route
        path="/admin"
        element={
          <Suspense fallback={null}>
            <AdminRoot />
          </Suspense>
        }
      />
      <Route
        path="/design"
        element={
          <Suspense fallback={null}>
            <Design />
          </Suspense>
        }
      />
      <Route path="/:username/preview" element={<Preview />} />
      <Route
        path="/:username/preview/settings"
        element={
          <Suspense fallback={null}>
            <OverlaySettings />
          </Suspense>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
