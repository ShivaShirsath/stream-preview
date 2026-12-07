import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import Preview from './pages/Preview';

const AdminRoot = lazy(() => import('./pages/AdminRoot'));

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/admin" replace />} />
      <Route
        path="/admin"
        element={
          <Suspense fallback={null}>
            <AdminRoot />
          </Suspense>
        }
      />
      <Route path="/:username/preview" element={<Preview />} />
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
}
