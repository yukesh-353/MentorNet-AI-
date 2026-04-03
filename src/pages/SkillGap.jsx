import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';
import { Link } from 'react-router-dom';

const SKILL_KEYWORDS = [
  'Python','Java','JavaScript','TypeScript','React','Node.js','Angular','Vue','Svelte',
  'SQL','MySQL','PostgreSQL','MongoDB','Firebase','Supabase','Redis',
  'AWS','Azure','GCP','Docker','Kubernetes','Linux','Terraform',
  'Machine Learning','Deep Learning','Data Science','AI','NLP','TensorFlow','PyTorch','Scikit-learn',
  'C','C++','C#','.NET','Spring Boot','Django','Flask','FastAPI','Express',
  'Git','GitHub','CI/CD','DevOps','Agile','Scrum','Jira',
  'Power BI','Tableau','Excel','Data Analysis','Statistics','R',
  'HTML','CSS','Tailwind','Bootstrap','REST API','GraphQL','Microservices',
  'Android','iOS','Flutter','React Native','Swift','Kotlin',
  'Cybersecurity','Networking','Cloud Computing','Blockchain','Web3',
  'Communication','Leadership','Problem Solving','Teamwork','Project Management',
  'Computer Science','Information Technology','Electronics','Mechanical','Civil',
  'Data Engineering','ETL','Hadoop','Spark','Kafka',
];

const CAREER_PATHS = [
  { id: 'software', label: 'Software Engineer', keywords: ['software','developer','engineer','backend','frontend','fullstack','full stack','web'] },
  { id: 'data', label: 'Data Scientist / Analyst', keywords: ['data scientist','data analyst','machine learning','ai','analytics','business intelligence','data engineer'] },
  { id: 'devops', label: 'DevOps / Cloud', keywords: ['devops','cloud','infrastructure','sre','platform','aws','azure','gcp'] },
  { id: 'mobile', label: 'Mobile Developer', keywords: ['android','ios','mobile','flutter','react native'] },
  { id: 'security', label: 'Cybersecurity', keywords: ['security','cybersecurity','penetration','ethical hacking','network'] },
  { id: 'management', label: 'Product / Management', keywords: ['product manager','project manager','scrum master','agile','business analyst'] },
];

// Extract skills from ALL profile fields
function extractSkills(user) {
  if (!user) return [];
  const text = [
    user.bio, user.position, user.company, user.department,
    user.degree, user.university, user.full_name
  ].filter(Boolean).join(' ').toLowerCase();
  return SKILL_KEYWORDS.filter(s => text.includes(s.toLowerCase()));
}

function detectCareerPath(user) {
  const text = `${user.position || ''} ${user.bio || ''} ${user.department || ''}`.toLowerCase();
  for (const path of CAREER_PATHS) {
    if (path.keywords.some(k => text.includes(k))) return path.label;
  }
  return 'General';
}

// Learning resources for skills
const RESOURCES = {
  'Python': 'https://www.python.org/about/gettingstarted/',
  'JavaScript': 'https://javascript.info/',
  'React': 'https://react.dev/learn',
  'SQL': 'https://www.w3schools.com/sql/',
  'Machine Learning': 'https://www.coursera.org/learn/machine-learning',
  'AWS': 'https://aws.amazon.com/training/',
  'Docker': 'https://docs.docker.com/get-started/',
  'Git': 'https://git-scm.com/book/en/v2',
  'Data Science': 'https://www.kaggle.com/learn',
  'TypeScript': 'https://www.typescriptlang.org/docs/',
};

export default function SkillGap() {
  const { profile, user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [alumni, setAlumni] = useState([]);
  const [student, setStudent] = useState(null);
  const [selectedPath, setSelectedPath] = useState('all');
  const [selectedAlumni, setSelectedAlumni] = useState(null);

  useEffect(() => {
    const load = async () => {
      const uid = profile?.id || user?.id;
      const [{ data: s }, { data: a }] = await Promise.all([
        supabase.from('users').select('*').eq('id', uid).single(),
        supabase.from('users').select('*').eq('role', 'alumni').eq('approval_status', 'approved').order('full_name'),
      ]);
      setStudent(s);
      setAlumni(a || []);
      setLoading(false);
    };
    load();
  }, []);

  const studentSkills = extractSkills(student);

  const filteredAlumni = selectedPath === 'all'
    ? alumni
    : alumni.filter(a => detectCareerPath(a) === selectedPath);

  // Aggregate skills from filtered alumni
  const alumniSkillMap = {};
  filteredAlumni.forEach(a => {
    extractSkills(a).forEach(s => { alumniSkillMap[s] = (alumniSkillMap[s] || 0) + 1; });
  });

  const allAlumniSkills = Object.entries(alumniSkillMap)
    .sort((a, b) => b[1] - a[1])
    .map(([skill, count]) => ({ skill, count, pct: Math.round((count / Math.max(filteredAlumni.length, 1)) * 100) }));

  const missingSkills = allAlumniSkills.filter(s => !studentSkills.includes(s.skill));
  const matchedSkills = allAlumniSkills.filter(s => studentSkills.includes(s.skill));

  // Selected alumni comparison
  const selectedAlumniSkills = selectedAlumni ? extractSkills(selectedAlumni) : [];
  const selectedMissing = selectedAlumniSkills.filter(s => !studentSkills.includes(s));
  const selectedMatched = selectedAlumniSkills.filter(s => studentSkills.includes(s));

  if (loading) return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center">
      <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Skill Gap Analysis</h1>
          <p className="text-gray-500 text-sm mt-1">Compare your profile with alumni and discover what to learn next</p>
        </div>

        {/* Student card */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 mb-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-blue-600 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden">
              {student?.avatar_url
                ? <img src={student.avatar_url} alt="" className="w-full h-full object-cover" />
                : <span className="text-white font-bold">{(student?.full_name || student?.email || 'S')[0].toUpperCase()}</span>
              }
            </div>
            <div className="flex-1">
              <p className="font-bold text-gray-900">{student?.full_name || student?.email}</p>
              <p className="text-sm text-gray-500">
                {[student?.degree, student?.department, student?.university].filter(Boolean).join(' · ') || 'Complete your profile for better analysis'}
              </p>
              {student?.cgpa && <p className="text-sm text-blue-600 mt-0.5">CGPA: {student.cgpa}/10</p>}
              <div className="flex flex-wrap gap-1.5 mt-2">
                {studentSkills.length > 0
                  ? studentSkills.map(s => (
                      <span key={s} className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-full font-medium">{s}</span>
                    ))
                  : <span className="text-xs text-gray-400 italic">No skills detected — update your bio, department, and degree in your profile</span>
                }
              </div>
            </div>
            <div className="text-right flex-shrink-0">
              <p className="text-3xl font-bold text-blue-600">{studentSkills.length}</p>
              <p className="text-xs text-gray-400">skills detected</p>
              <Link to="/profile" className="text-xs text-blue-500 hover:underline mt-1 block">Update profile →</Link>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Alumni list */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-gray-100">
                <h2 className="font-bold text-gray-900 mb-3">Alumni ({filteredAlumni.length})</h2>
                <select value={selectedPath} onChange={e => { setSelectedPath(e.target.value); setSelectedAlumni(null); }}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-blue-500">
                  <option value="all">All Career Paths</option>
                  {CAREER_PATHS.map(p => <option key={p.id} value={p.label}>{p.label}</option>)}
                </select>
              </div>
              <div className="overflow-y-auto max-h-[500px]">
                {filteredAlumni.length === 0
                  ? <p className="text-center text-gray-400 py-8 text-sm">No alumni in this category</p>
                  : filteredAlumni.map(a => {
                      const aSkills = extractSkills(a);
                      const overlap = aSkills.filter(s => studentSkills.includes(s)).length;
                      const matchPct = aSkills.length > 0 ? Math.round((overlap / aSkills.length) * 100) : 0;
                      const isSelected = selectedAlumni?.id === a.id;
                      const missing = aSkills.filter(s => !studentSkills.includes(s)).length;
                      return (
                        <button key={a.id} onClick={() => setSelectedAlumni(isSelected ? null : a)}
                          className={`w-full flex items-center gap-3 px-4 py-3 border-b border-gray-50 hover:bg-gray-50 text-left transition-colors ${isSelected ? 'bg-blue-50 border-l-4 border-l-blue-500' : ''}`}>
                          <div className="w-9 h-9 bg-gradient-to-br from-orange-400 to-red-500 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden">
                            {a.avatar_url
                              ? <img src={a.avatar_url} alt="" className="w-full h-full object-cover" />
                              : <span className="text-white text-xs font-bold">{(a.full_name || a.email || 'A')[0].toUpperCase()}</span>
                            }
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-gray-900 truncate">{a.full_name || a.email}</p>
                            <p className="text-xs text-gray-500 truncate">{[a.position, a.company].filter(Boolean).join(' · ') || detectCareerPath(a)}</p>
                            {missing > 0 && <p className="text-xs text-red-500 mt-0.5">{missing} skills to learn</p>}
                          </div>
                          <div className="flex-shrink-0 text-right">
                            <p className={`text-sm font-bold ${matchPct >= 60 ? 'text-green-600' : matchPct >= 30 ? 'text-orange-500' : 'text-red-500'}`}>{matchPct}%</p>
                            <p className="text-xs text-gray-400">match</p>
                          </div>
                        </button>
                      );
                    })
                }
              </div>
            </div>
          </div>

          {/* Analysis panel */}
          <div className="lg:col-span-2 space-y-5">
            {selectedAlumni ? (
              /* Individual comparison */
              <div className="space-y-4">
                {/* Alumni header */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-12 h-12 bg-gradient-to-br from-orange-400 to-red-500 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0">
                      {selectedAlumni.avatar_url
                        ? <img src={selectedAlumni.avatar_url} alt="" className="w-full h-full object-cover" />
                        : <span className="text-white font-bold">{(selectedAlumni.full_name || 'A')[0].toUpperCase()}</span>
                      }
                    </div>
                    <div className="flex-1">
                      <p className="font-bold text-gray-900">{selectedAlumni.full_name || selectedAlumni.email}</p>
                      <p className="text-sm text-gray-500">{[selectedAlumni.position, selectedAlumni.company].filter(Boolean).join(' at ') || detectCareerPath(selectedAlumni)}</p>
                      <div className="flex gap-3 mt-1 text-xs text-gray-400">
                        {selectedAlumni.university && <span>🎓 {selectedAlumni.university}</span>}
                        {selectedAlumni.cgpa && <span>⭐ CGPA {selectedAlumni.cgpa}/10</span>}
                        {selectedAlumni.graduation_year && <span>📅 {selectedAlumni.graduation_year}</span>}
                      </div>
                    </div>
                    <div className="flex gap-2 flex-shrink-0">
                      <Link to={`/user/${selectedAlumni.id}`}
                        className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs rounded-lg font-medium">
                        Full Profile
                      </Link>
                      <button onClick={() => setSelectedAlumni(null)} className="text-gray-400 hover:text-gray-600 p-1">
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                    </div>
                  </div>
                  {selectedAlumni.bio && <p className="text-sm text-gray-600 bg-gray-50 rounded-xl p-3">{selectedAlumni.bio}</p>}
                </div>

                {/* Skills to learn */}
                <div className="bg-white rounded-2xl border border-red-200 shadow-sm p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="font-bold text-gray-900">Skills to Learn from {selectedAlumni.full_name?.split(' ')[0] || 'this Alumni'}</h3>
                      <p className="text-xs text-gray-400 mt-0.5">Based on their profile — {selectedMissing.length} skills you don't have yet</p>
                    </div>
                    <span className="text-2xl font-bold text-red-500">{selectedMissing.length}</span>
                  </div>
                  {selectedMissing.length === 0 ? (
                    <div className="text-center py-4">
                      <p className="text-green-600 font-semibold">🎉 You already have all their skills!</p>
                      <p className="text-xs text-gray-400 mt-1">Try clicking another alumni to find more to learn</p>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {selectedMissing.map(s => (
                        <div key={s} className="group relative">
                          {RESOURCES[s] ? (
                            <a href={RESOURCES[s]} target="_blank" rel="noreferrer"
                              className="flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 text-xs rounded-lg font-medium hover:bg-red-100 transition-colors">
                              {s}
                              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                            </a>
                          ) : (
                            <span className="px-3 py-1.5 bg-red-50 text-red-700 border border-red-200 text-xs rounded-lg font-medium block">{s}</span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Shared skills */}
                {selectedMatched.length > 0 && (
                  <div className="bg-white rounded-2xl border border-green-200 shadow-sm p-5">
                    <div className="flex items-center justify-between mb-3">
                      <div>
                        <h3 className="font-bold text-gray-900">Skills You Share</h3>
                        <p className="text-xs text-gray-400 mt-0.5">Common ground with this alumni</p>
                      </div>
                      <span className="text-2xl font-bold text-green-500">{selectedMatched.length}</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedMatched.map(s => (
                        <span key={s} className="px-3 py-1.5 bg-green-50 text-green-700 border border-green-200 text-xs rounded-lg font-medium">{s}</span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Career comparison */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
                  <h3 className="font-bold text-gray-900 mb-3">Profile Comparison</h3>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    {[
                      { label: 'University', you: student?.university, them: selectedAlumni.university },
                      { label: 'Degree', you: student?.degree, them: selectedAlumni.degree },
                      { label: 'Department', you: student?.department, them: selectedAlumni.department },
                      { label: 'CGPA', you: student?.cgpa ? `${student.cgpa}/10` : null, them: selectedAlumni.cgpa ? `${selectedAlumni.cgpa}/10` : null },
                      { label: 'Grad Year', you: student?.graduation_year, them: selectedAlumni.graduation_year },
                    ].filter(r => r.you || r.them).map(row => (
                      <div key={row.label} className="col-span-2 grid grid-cols-3 gap-2 items-center py-2 border-b border-gray-50 last:border-0">
                        <span className="text-xs font-semibold text-gray-400 uppercase">{row.label}</span>
                        <span className="text-xs text-blue-700 bg-blue-50 px-2 py-1 rounded-lg text-center">{row.you || '—'}</span>
                        <span className="text-xs text-orange-700 bg-orange-50 px-2 py-1 rounded-lg text-center">{row.them || '—'}</span>
                      </div>
                    ))}
                    <div className="col-span-2 grid grid-cols-3 gap-2 mt-1">
                      <span />
                      <span className="text-xs text-center text-blue-500 font-medium">You</span>
                      <span className="text-xs text-center text-orange-500 font-medium">{selectedAlumni.full_name?.split(' ')[0] || 'Alumni'}</span>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* Aggregate view */
              <>
                <div className="grid grid-cols-3 gap-4">
                  {[
                    { label: 'Skills You Have', value: matchedSkills.length, color: 'text-green-600', bg: 'bg-green-50' },
                    { label: 'Skills to Learn', value: missingSkills.length, color: 'text-red-600', bg: 'bg-red-50' },
                    { label: 'Match Rate', value: allAlumniSkills.length > 0 ? `${Math.round((matchedSkills.length / allAlumniSkills.length) * 100)}%` : '—', color: 'text-blue-600', bg: 'bg-blue-50' },
                  ].map(s => (
                    <div key={s.label} className={`${s.bg} rounded-2xl p-4 text-center`}>
                      <p className={`text-3xl font-bold ${s.color}`}>{s.value}</p>
                      <p className="text-xs text-gray-500 mt-1">{s.label}</p>
                    </div>
                  ))}
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
                  <h3 className="font-bold text-gray-900 mb-1">Skills to Learn</h3>
                  <p className="text-xs text-gray-400 mb-4">Skills alumni have that you don't — sorted by how common they are. Click a skill with 🔗 to learn it.</p>
                  {missingSkills.length === 0
                    ? <p className="text-center text-gray-400 py-6 text-sm">You already match all detected alumni skills. Add more to your profile for deeper analysis.</p>
                    : <div className="space-y-2">
                        {missingSkills.slice(0, 15).map(({ skill, pct }) => (
                          <div key={skill} className="flex items-center gap-3">
                            <div className="w-32 flex-shrink-0">
                              {RESOURCES[skill]
                                ? <a href={RESOURCES[skill]} target="_blank" rel="noreferrer"
                                    className="text-sm text-blue-600 hover:underline font-medium flex items-center gap-1">
                                    {skill} <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></svg>
                                  </a>
                                : <span className="text-sm text-gray-700 font-medium">{skill}</span>
                              }
                            </div>
                            <div className="flex-1 bg-gray-100 rounded-full h-2">
                              <div className="bg-red-400 h-2 rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-xs text-gray-400 w-16 text-right flex-shrink-0">{pct}% of alumni</span>
                          </div>
                        ))}
                      </div>
                  }
                </div>

                {matchedSkills.length > 0 && (
                  <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5">
                    <h3 className="font-bold text-gray-900 mb-1">Skills You Already Have ✓</h3>
                    <p className="text-xs text-gray-400 mb-4">Your skills that match alumni profiles</p>
                    <div className="space-y-2">
                      {matchedSkills.map(({ skill, pct }) => (
                        <div key={skill} className="flex items-center gap-3">
                          <span className="w-32 text-sm text-gray-700 font-medium flex-shrink-0">{skill}</span>
                          <div className="flex-1 bg-gray-100 rounded-full h-2">
                            <div className="bg-green-400 h-2 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs text-gray-400 w-16 text-right flex-shrink-0">{pct}% of alumni</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-sm text-blue-800">
                  <p className="font-semibold mb-1">💡 Get a better analysis</p>
                  <p className="text-blue-700 text-xs">Click any alumni on the left to see exactly which skills they have that you don't, with direct learning links. Update your <Link to="/profile" className="underline font-medium">profile</Link> with your bio, department, and degree for more accurate results.</p>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
