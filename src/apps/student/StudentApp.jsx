import { Routes, Route, Navigate } from 'react-router-dom';
import SharedSidebar from '../../shared/components/SharedSidebar';
import StudentDashboard from './pages/StudentDashboard';
import Chat from '../../pages/Chat';
import Profile from '../../pages/Profile';
import FindPeople from '../../pages/FindPeople';
import AIChatbot from '../../pages/AIChatbot';
import SkillGap from '../../pages/SkillGap';
import UserProfile from '../../pages/UserProfile';
import VideoCall from '../../pages/VideoCall';

const menuItems = [
  { path: '/', name: 'Dashboard', roles: ['student'], icon: <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg> },
  { path: '/mentors', name: 'Find People', roles: ['student'], icon: <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" /></svg> },
  { path: '/chat', name: 'Messages', roles: ['student'], icon: <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg> },
  { path: '/chatbot', name: 'AI Chatbot', roles: ['student'], icon: <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" /></svg> },
  { path: '/skill-gap', name: 'Skill Gap', roles: ['student'], icon: <svg width="20" height="20" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg> },
];

const Placeholder = ({ title }) => (
  <div className="min-h-screen bg-gray-50 p-6">
    <div className="max-w-4xl mx-auto bg-white rounded-xl border border-gray-200 p-8 text-center">
      <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
      <p className="text-gray-500 mt-2">Coming soon</p>
    </div>
  </div>
);

function StudentApp() {
  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <SharedSidebar menuItems={menuItems} />
      <div className="flex-1 overflow-auto">
        <Routes>
          <Route path="/" element={<StudentDashboard />} />
          <Route path="/mentors" element={<FindPeople onlyUnconnected={true} />} />
          <Route path="/chat" element={<Chat />} />
          <Route path="/chatbot" element={<AIChatbot />} />
          <Route path="/skill-gap" element={<SkillGap />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/user/:id" element={<UserProfile />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </div>
  );
}

export default StudentApp;
