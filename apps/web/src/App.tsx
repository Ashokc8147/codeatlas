import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import RepositoryPage from './pages/RepositoryPage';
import ChatPage from './pages/ChatPage';
import GraphPage from './pages/GraphPage';
import SearchPage from './pages/SearchPage';
import SecurityPage from './pages/SecurityPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/repo/:id" element={<RepositoryPage />} />
        <Route path="/repo/:id/chat" element={<ChatPage />} />
        <Route path="/repo/:id/graph" element={<GraphPage />} />
        <Route path="/repo/:id/search" element={<SearchPage />} />
        <Route path="/repo/:id/security" element={<SecurityPage />} />
      </Route>
    </Routes>
  );
}
