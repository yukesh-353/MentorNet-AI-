import { useState, useRef, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`;
const HAS_KEY = GEMINI_API_KEY && GEMINI_API_KEY !== 'your_gemini_api_key_here';

const SUGGESTIONS = [
  "Which alumni should I connect with for a career in data science?",
  "Compare my profile with alumni in software engineering",
  "What skills should I develop based on alumni career paths?",
  "How do I prepare for interviews at top tech companies?",
  "What career path should I choose based on my background?",
  "How do I negotiate a job offer?",
];

function buildSystemPrompt(student, alumniList) {
  const studentInfo = student ? `
## About the Student You're Advising
- Name: ${student.full_name || student.email}
- University: ${student.university || 'Not specified'}
- Department: ${student.department || 'Not specified'}
- Degree: ${student.degree || 'Not specified'}
- Graduation Year: ${student.graduation_year || 'Not specified'}
- CGPA: ${student.cgpa ? `${student.cgpa}/10` : 'Not specified'}
- Bio: ${student.bio || 'Not provided'}
- LinkedIn: ${student.linkedin_url || 'Not set'}
- GitHub: ${student.github_url || 'Not set'}
` : '';

  const alumniInfo = alumniList.length > 0 ? `
## Alumni Network (${alumniList.length} alumni available on MentorNet)
${alumniList.map((a, i) => `
[Alumni ${i + 1}] ${a.full_name || a.email}
  • Current Role: ${a.position || 'Not specified'} at ${a.company || 'Not specified'}
  • University: ${a.university || 'Not specified'} | Dept: ${a.department || 'Not specified'}
  • Degree: ${a.degree || 'Not specified'} | Grad Year: ${a.graduation_year || 'Not specified'}
  • CGPA: ${a.cgpa ? `${a.cgpa}/10` : 'Not specified'}
  • Bio: ${a.bio || 'Not provided'}
`).join('')}
` : 'No alumni data available yet.';

  return `You are Aria, a highly intelligent and empathetic AI career advisor on MentorNet AI.

You have complete access to the student's profile and the entire alumni network. Your job is to give deeply personalized, data-driven career guidance.

${studentInfo}
${alumniInfo}

## How You Must Respond

### For short replies like "yes", "no", "ok", "sure", "yeah":
- NEVER just say "Great!" or repeat yourself
- Treat "yes" as confirmation to continue the previous topic with MORE depth
- Treat "no" as a signal to pivot — ask what they'd prefer instead
- Example: If you asked "Would you like me to compare your profile with alumni in software?" and they say "yes" → immediately do the comparison with real data
- Example: If they say "no" → say "No problem! What area would you like to explore instead?"

### For career questions:
- Always reference SPECIFIC alumni by name from the network
- Compare the student's CGPA, department, graduation year with relevant alumni
- Point out skill gaps based on what alumni in their target field have
- Give a clear, actionable 3-step plan

### Communication style:
- Professional but warm — like a senior mentor who genuinely cares
- Use structured formatting: bullet points, numbered steps, bold for emphasis
- Keep responses focused — don't ramble
- Always end with a follow-up question to keep the conversation going
- Never give the same response twice — vary your language and depth

### What you can do:
1. Compare student profile vs alumni profiles (CGPA, skills, career path)
2. Recommend specific alumni to connect with and WHY
3. Identify skill gaps based on alumni career trajectories
4. Create personalized career roadmaps
5. Give interview prep advice tailored to specific companies alumni work at
6. Analyze LinkedIn/GitHub presence vs alumni benchmarks`;
}

function AIChatbot() {
  const { profile, user } = useAuth();
  const firstName = (profile?.full_name || user?.email || 'Student').split(' ')[0];

  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: `Hello ${firstName}! 👋 I'm Aria, your AI career advisor on MentorNet.\n\nI have access to your profile and our alumni network data, so I can give you personalized career advice, help you find the right mentors, and compare your profile with alumni who've succeeded in your field of interest.\n\nWhat would you like to explore today?`
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingContext, setLoadingContext] = useState(true);
  const [error, setError] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');

  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, loading]);

  // Load student profile + all alumni data on mount
  useEffect(() => {
    const loadContext = async () => {
      try {
        const userId = profile?.id || user?.id;

        // Fetch full student profile
        const { data: studentData } = await supabase
          .from('users')
          .select('id,full_name,email,university,department,degree,graduation_year,cgpa,bio,linkedin_url,github_url,position,company')
          .eq('id', userId)
          .single();

        // Fetch all alumni profiles
        const { data: alumniData } = await supabase
          .from('users')
          .select('id,full_name,email,university,department,degree,graduation_year,cgpa,bio,linkedin_url,github_url,position,company')
          .eq('role', 'alumni')
          .eq('approval_status', 'approved')
          .order('full_name');

        const prompt = buildSystemPrompt(studentData, alumniData || []);
        setSystemPrompt(prompt);
      } catch (e) {
        console.error('Failed to load context:', e);
        setSystemPrompt(buildSystemPrompt(profile, []));
      } finally {
        setLoadingContext(false);
      }
    };
    if (profile?.id || user?.id) loadContext();
  }, [profile?.id]);

  const sendMessage = async (text) => {
    const msg = (text || input).trim();
    if (!msg || loading || loadingContext) return;
    setInput('');
    setError('');

    const newMessages = [...messages, { role: 'user', content: msg }];
    setMessages(newMessages);
    setLoading(true);

    if (!HAS_KEY) {
      setTimeout(() => {
        setMessages(prev => [...prev, { role: 'assistant', content: getFallback(msg, newMessages) }]);
        setLoading(false);
      }, 600);
      return;
    }

    try {
      const contents = newMessages
        .filter((_, i) => i > 0)
        .map(m => ({
          role: m.role === 'user' ? 'user' : 'model',
          parts: [{ text: m.content }]
        }));

      const res = await fetch(GEMINI_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 1024, topP: 0.9 }
        })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err?.error?.message || `API error ${res.status}`);
      }

      const data = await res.json();
      const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (!reply) throw new Error('Empty response');

      setMessages(prev => [...prev, { role: 'assistant', content: reply }]);
    } catch (e) {
      console.error('Gemini error:', e.message);
      if (e.message.includes('API_KEY') || e.message.includes('403')) {
        setError('Invalid API key. Add your Gemini API key to .env → VITE_GEMINI_API_KEY');
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: getFallback(msg) }]);
      }
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  };

  const clearChat = () => {
    setMessages([{
      role: 'assistant',
      content: `Hello ${firstName}! 👋 I'm Aria. I have your profile and alumni network data ready. How can I help you today?`
    }]);
    setError('');
  };

  const renderContent = (text) => {
    return text.split('\n').map((line, i) => {
      if (line.startsWith('### ')) return <p key={i} className="font-bold text-gray-900 mt-3 mb-1">{line.slice(4)}</p>;
      if (line.startsWith('## ')) return <p key={i} className="font-bold text-gray-900 mt-3 mb-1 text-base">{line.slice(3)}</p>;
      if (line.startsWith('**') && line.endsWith('**')) return <p key={i} className="font-semibold mt-2">{line.slice(2, -2)}</p>;
      if (line.startsWith('* ') || line.startsWith('- ')) return <li key={i} className="ml-4 list-disc leading-relaxed">{line.slice(2)}</li>;
      if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal leading-relaxed">{line.replace(/^\d+\.\s/, '')}</li>;
      if (line === '') return <br key={i} />;
      return <p key={i} className="leading-relaxed">{line}</p>;
    });
  };

  return (
    <div className="flex flex-col h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex items-center gap-3 flex-shrink-0 shadow-sm">
        <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-violet-600 rounded-xl flex items-center justify-center shadow">
          <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17H3a2 2 0 01-2-2V5a2 2 0 012-2h14a2 2 0 012 2v10a2 2 0 01-2 2h-2" />
          </svg>
        </div>
        <div>
          <h1 className="text-base font-bold text-gray-900">Aria — AI Career Advisor</h1>
          <p className="text-xs flex items-center gap-1">
            {loadingContext
              ? <span className="text-orange-500 animate-pulse">⏳ Loading alumni data...</span>
              : <span className="text-green-500">✓ Alumni network loaded · Powered by Gemini AI</span>
            }
          </p>
        </div>
        <button onClick={clearChat} className="ml-auto text-xs text-gray-400 hover:text-gray-600 px-3 py-1.5 rounded-lg hover:bg-gray-100 transition-colors flex items-center gap-1">
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
          New chat
        </button>
      </div>

      {error && <div className="bg-red-50 border-b border-red-200 px-4 py-2 text-xs text-red-700">{error}</div>}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
        {messages.map((msg, i) => (
          <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {msg.role === 'assistant' && (
              <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-violet-600 rounded-full flex items-center justify-center flex-shrink-0 mt-1 shadow text-white text-xs font-bold">A</div>
            )}
            <div className={`max-w-sm lg:max-w-2xl ${msg.role === 'user' ? 'order-first' : ''}`}>
              <div className={`px-4 py-3 rounded-2xl text-sm ${
                msg.role === 'user'
                  ? 'bg-blue-600 text-white rounded-br-sm ml-auto'
                  : 'bg-white text-gray-800 rounded-bl-sm shadow-sm border border-gray-100'
              }`}>
                {msg.role === 'assistant'
                  ? <div className="space-y-0.5">{renderContent(msg.content)}</div>
                  : msg.content
                }
              </div>
            </div>
            {msg.role === 'user' && (
              <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center flex-shrink-0 mt-1">
                <span className="text-white text-xs font-bold">{firstName[0].toUpperCase()}</span>
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="flex gap-3 justify-start">
            <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-violet-600 rounded-full flex items-center justify-center flex-shrink-0 shadow text-white text-xs font-bold">A</div>
            <div className="bg-white border border-gray-100 shadow-sm px-4 py-3 rounded-2xl rounded-bl-sm flex items-center gap-1.5">
              <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}

        {messages.length === 1 && !loading && !loadingContext && (
          <div className="flex flex-wrap gap-2 justify-center pt-2">
            {SUGGESTIONS.map(s => (
              <button key={s} onClick={() => sendMessage(s)}
                className="px-3 py-2 bg-white border border-gray-200 hover:border-blue-400 hover:bg-blue-50 text-gray-600 hover:text-blue-700 text-xs rounded-xl transition-colors shadow-sm">
                {s}
              </button>
            ))}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="bg-white border-t border-gray-200 px-4 py-3 flex-shrink-0">
        <div className="flex items-end gap-2 max-w-4xl mx-auto">
          <div className="flex-1 bg-gray-100 rounded-2xl px-4 py-2.5 flex items-end min-h-[44px]">
            <textarea ref={inputRef} value={input}
              onChange={e => { setInput(e.target.value); e.target.style.height = 'auto'; e.target.style.height = Math.min(e.target.scrollHeight, 120) + 'px'; }}
              onKeyDown={handleKey}
              placeholder={loadingContext ? 'Loading alumni data...' : 'Ask about careers, alumni, skills, or advice...'}
              rows={1} disabled={loading || loadingContext}
              className="flex-1 bg-transparent text-sm text-gray-900 placeholder-gray-500 focus:outline-none resize-none leading-relaxed disabled:opacity-50"
              style={{ minHeight: '24px', maxHeight: '120px' }} />
          </div>
          <button onClick={() => sendMessage()} disabled={!input.trim() || loading || loadingContext}
            className="w-11 h-11 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white rounded-full flex items-center justify-center shadow flex-shrink-0 transition-colors">
            {loading
              ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              : <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" style={{ transform: 'rotate(45deg) translateX(1px)' }}>
                  <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z" />
                </svg>
            }
          </button>
        </div>
        <p className="text-xs text-gray-400 text-center mt-1.5">Enter to send · Shift+Enter for new line</p>
      </div>
    </div>
  );
}

function getFallback(msg, history = []) {
  const m = msg.toLowerCase().trim();
  const lastBotMsg = [...history].reverse().find(h => h.role === 'assistant')?.content || '';

  // Handle yes/no/short confirmations contextually
  const isYes = /^(yes|yeah|yep|sure|ok|okay|yup|absolutely|definitely|please|go ahead|do it)$/i.test(m);
  const isNo = /^(no|nope|nah|not really|skip|never mind|nevermind)$/i.test(m);

  if (isYes) {
    if (lastBotMsg.includes('compare') || lastBotMsg.includes('alumni')) {
      return `Absolutely! Let me break this down for you.\n\nBased on the alumni in our network, here's what a strong career trajectory looks like:\n\n**What successful alumni have in common:**\n• Strong foundational skills in their core domain\n• At least 1-2 internships or projects before graduation\n• Active LinkedIn presence and GitHub portfolio\n• Connected with mentors early in their career\n\n**For your profile specifically:**\nI'd recommend starting by filling out your profile completely — your CGPA, department, and bio help me give you much more targeted advice.\n\nWould you like me to suggest which alumni to connect with first, or would you prefer a skill gap analysis?`;
    }
    if (lastBotMsg.includes('skill') || lastBotMsg.includes('learn')) {
      return `Great! Here's a focused skill development roadmap:\n\n**Phase 1 — Foundation (1-2 months)**\n• Pick one core technical skill relevant to your field\n• Complete one online course (Coursera, Udemy, or YouTube)\n\n**Phase 2 — Application (2-3 months)**\n• Build 2 real projects using that skill\n• Push everything to GitHub\n\n**Phase 3 — Visibility (ongoing)**\n• Update your LinkedIn with projects\n• Connect with alumni who use these skills professionally\n\nWhich field are you targeting — software development, data science, or something else?`;
    }
    return `Perfect! Let's dive deeper.\n\nTo give you the most relevant advice, could you tell me:\n1. What career field interests you most?\n2. Are you looking for internships or full-time roles?\n3. Any specific companies you're targeting?\n\nThe more context you give me, the more personalized I can make this for you.`;
  }

  if (isNo) {
    return `No problem at all! Let's take a different approach.\n\nHere are some other ways I can help you today:\n\n• 🎯 **Career path exploration** — discover what roles suit your background\n• 👥 **Alumni matching** — find the right mentors for your goals\n• 📝 **Resume & LinkedIn tips** — stand out to recruiters\n• 🎤 **Interview preparation** — practice for your target companies\n\nWhat sounds most useful to you right now?`;
  }

  // Greetings
  if (/^(hi|hello|hey|good\s(morning|afternoon|evening))/.test(m)) {
    return `Hello! 👋 I'm Aria, your AI career advisor on MentorNet.\n\nI have access to your profile and our alumni network, so I can give you genuinely personalized advice — not just generic tips.\n\nHere's what I can help you with:\n• Compare your profile with alumni who've succeeded in your field\n• Identify skill gaps and create a learning roadmap\n• Recommend specific alumni to connect with\n• Prepare you for interviews at top companies\n\nWhat's your biggest career challenge right now?`;
  }

  // How are you
  if (m.includes('how are you') || m.includes('how r u')) {
    return `I'm doing great and ready to help you make some serious career moves! 💪\n\nMore importantly — how are *you* doing? Are you in the middle of job hunting, still exploring options, or working on building your skills?\n\nTell me where you're at and I'll tailor my advice accordingly.`;
  }

  // Alumni/mentor related
  if (m.includes('alumni') || m.includes('mentor') || m.includes('connect')) {
    return `Great thinking — connecting with the right alumni can genuinely accelerate your career.\n\nHere's how to make the most of MentorNet's alumni network:\n\n**Step 1: Identify your target**\nLook for alumni working in your desired role or company. Check their department, graduation year, and current position.\n\n**Step 2: Send a meaningful request**\nDon't just click connect — when you message them, be specific:\n*"Hi [Name], I'm a [your degree] student interested in [their field]. I noticed you work at [company] — I'd love to learn about your journey there."*\n\n**Step 3: Come prepared**\nHave 3-4 specific questions ready before your first conversation.\n\nWould you like me to suggest which alumni from our network would be the best match for your goals?`;
  }

  // Skills
  if (m.includes('skill') || m.includes('learn') || m.includes('improve')) {
    return `Smart move focusing on skills — that's what separates candidates in competitive markets.\n\nBased on what top alumni in our network have built their careers on, here are the most impactful skills by category:\n\n**For Software/Tech roles:**\n• Python, JavaScript, or Java (pick one, go deep)\n• Data structures & algorithms (essential for interviews)\n• Cloud basics (AWS/Azure free tier)\n• Git & GitHub (non-negotiable)\n\n**For Data/Analytics roles:**\n• Python + Pandas + SQL\n• Data visualization (Tableau or Power BI)\n• Statistics fundamentals\n\n**For any role:**\n• Clear written communication\n• Problem-solving documentation\n• LinkedIn optimization\n\nWhat's your target field? I can give you a more specific roadmap.`;
  }

  // Interview
  if (m.includes('interview') || m.includes('prepare') || m.includes('job')) {
    return `Interview prep is where most students either win or lose the opportunity — let's make sure you win.\n\n**The 4-part preparation framework:**\n\n**1. Company Research (2-3 hours)**\n• Read their recent news, products, and culture page\n• Understand their tech stack or business model\n• Prepare 3 thoughtful questions to ask them\n\n**2. Technical Preparation**\n• Practice 50-100 LeetCode problems (Easy + Medium)\n• Review your core subject fundamentals\n• Build or review 2-3 projects you can discuss in depth\n\n**3. Behavioral Preparation (STAR method)**\n• Prepare 5-6 stories: leadership, failure, teamwork, achievement\n• Practice out loud — not just in your head\n\n**4. Mock Interviews**\n• Connect with alumni on MentorNet who work at your target companies\n• They can give you insider tips that no guide can\n\nWhich part would you like to go deeper on?`;
  }

  // Default
  return `That's a thoughtful question. Let me give you a structured perspective.\n\nTo make my advice as relevant as possible to your situation, it would help to know:\n\n• What's your target career field or role?\n• Are you currently a student or recent graduate?\n• What's your biggest challenge right now — skills, networking, or job applications?\n\nThe more specific you are, the more targeted and useful my advice will be. What would you like to focus on?`;
}

export default AIChatbot;
