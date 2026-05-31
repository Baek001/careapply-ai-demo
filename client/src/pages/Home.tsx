/**
 * 국민행복 신청도우미 AI — 메인 페이지
 * Design: 공공 신뢰 + 따뜻한 디지털 (딥 인디고 + 웜 앰버)
 * Font: Noto Sans KR
 * Flow: 랜딩 → 입력 마법사(5단계) → AI 분석 → 결과 대시보드
 */

import { useState, useEffect, useRef } from "react";
import {
  calculateMatches,
  type UserProfile,
  type MatchResult,
  REGIONS,
  HOUSEHOLD_TYPES,
  INCOME_LEVELS,
  ISSUE_OPTIONS,
} from "@/lib/welfareData";
import { getAgent, loginWithId, saveProfile, sendAgentMessage } from "@/lib/api";
import { IdLogin } from "@/components/IdLogin";
import { PersonalAgent } from "@/components/PersonalAgent";
import type { AgentRecord } from "@shared/api";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Circle,
  FileText,
  MapPin,
  Users,
  TrendingUp,
  AlertCircle,
  Copy,
  ExternalLink,
  Star,
  Shield,
  Zap,
  Heart,
  ArrowRight,
  Phone,
  Building2,
  ChevronDown,
  ChevronUp,
  Search,
  ClipboardList,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";

// ─── 상수 ───────────────────────────────────────────────────────────────────
const HERO_IMG = "https://d2xsxph8kpxj0f.cloudfront.net/310519663648540876/K9rkrH2rs3JMsmdhTqfvtd/hero-bg-JFfFU9JdS6UZpnSebXBnQj.webp";
const AI_IMG = "https://d2xsxph8kpxj0f.cloudfront.net/310519663648540876/K9rkrH2rs3JMsmdhTqfvtd/ai-analysis-e3kp9e5WFM89dqrnoG2N8U.webp";
const WAVE_BG = "https://d2xsxph8kpxj0f.cloudfront.net/310519663648540876/K9rkrH2rs3JMsmdhTqfvtd/welfare-cards-bg-dgg6edBguD9ca8XcuNyWgH.webp";

const STEPS = [
  { id: 1, label: "기본 정보", icon: "👤" },
  { id: 2, label: "가구 상황", icon: "🏠" },
  { id: 3, label: "소득 수준", icon: "💰" },
  { id: 4, label: "건강·돌봄", icon: "❤️" },
  { id: 5, label: "어려운 점", icon: "🆘" },
];

const AI_MESSAGES = [
  "공공데이터포털 복지서비스 데이터 조회 중...",
  "복지로 지원 기준 데이터 분석 중...",
  "소득·가구 기준 적합성 검토 중...",
  "지역별 복지기관 매칭 중...",
  "개인 복지 에이전트 요약 저장 중...",
  "맞춤 서비스 목록 생성 완료!",
];

const USER_ID_STORAGE_KEY = "careapply_user_id";

// ─── 점수 게이지 컴포넌트 ────────────────────────────────────────────────────
function ScoreGauge({ score, size = 80 }: { score: number; size?: number }) {
  const [animated, setAnimated] = useState(false);
  const radius = size * 0.4;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (animated ? (score / 100) * circumference : circumference);
  const color = score >= 80 ? "#10B981" : score >= 60 ? "#F59E0B" : score >= 40 ? "#3B82F6" : "#94A3B8";

  useEffect(() => {
    const t = setTimeout(() => setAnimated(true), 100);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          fill="none" stroke="#E2E8F0" strokeWidth={size * 0.08}
        />
        <circle
          cx={size / 2} cy={size / 2} r={radius}
          fill="none" stroke={color} strokeWidth={size * 0.08}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(0.23, 1, 0.32, 1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="font-bold" style={{ fontSize: size * 0.22, color }}>
          {score}
        </span>
      </div>
    </div>
  );
}

// ─── 타이핑 효과 컴포넌트 ────────────────────────────────────────────────────
function TypingText({ text, delay = 0 }: { text: string; delay?: number }) {
  const [displayed, setDisplayed] = useState("");
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setStarted(true), delay);
    return () => clearTimeout(t);
  }, [delay]);

  useEffect(() => {
    if (!started) return;
    let i = 0;
    const interval = setInterval(() => {
      if (i < text.length) {
        setDisplayed(text.slice(0, i + 1));
        i++;
      } else {
        clearInterval(interval);
      }
    }, 30);
    return () => clearInterval(interval);
  }, [started, text]);

  return <span>{displayed}{started && displayed.length < text.length && <span className="animate-pulse">|</span>}</span>;
}

// ─── 메인 컴포넌트 ──────────────────────────────────────────────────────────
type AppView = "landing" | "wizard" | "analyzing" | "result";

export default function Home() {
  const [view, setView] = useState<AppView>("landing");
  const [step, setStep] = useState(1);
  const [stepDir, setStepDir] = useState<"forward" | "backward">("forward");
  const [profile, setProfile] = useState<Partial<UserProfile>>({
    issues: [],
  });
  const [result, setResult] = useState<MatchResult | null>(null);
  const [aiMsgIdx, setAiMsgIdx] = useState(0);
  const [expandedCard, setExpandedCard] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);
  const [checkedDocs, setCheckedDocs] = useState<Set<string>>(new Set());
  const [userId, setUserId] = useState(() => localStorage.getItem(USER_ID_STORAGE_KEY) || "");
  const [agent, setAgent] = useState<AgentRecord | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [agentLoading, setAgentLoading] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const handleLogin = async (nextUserId: string) => {
    setLoginLoading(true);
    try {
      const response = await loginWithId(nextUserId);
      localStorage.setItem(USER_ID_STORAGE_KEY, response.userId);
      setUserId(response.userId);
      setAgent(response.agent);
      toast.success(`${response.userId}님의 개인 에이전트를 불러왔습니다.`);
    } catch (error) {
      const fallbackId = nextUserId.trim();
      localStorage.setItem(USER_ID_STORAGE_KEY, fallbackId);
      setUserId(fallbackId);
      setAgent({ userId: fallbackId, profile: null, recommendation: null, summary: null, updatedAt: null });
      toast.warning("Cloudflare API 연결 전까지 브라우저에서 임시로 시작합니다.");
      console.warn(error);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(USER_ID_STORAGE_KEY);
    setUserId("");
    setAgent(null);
    toast.info("다른 아이디로 시작할 수 있습니다.");
  };

  const startWizard = () => {
    if (!userId) {
      toast.info("먼저 아이디만 입력해 개인 에이전트를 만들어 주세요.");
      document.getElementById("agent-login")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setView("wizard");
  };

  const finishAnalysis = async () => {
    const completeProfile = profile as UserProfile;
    let nextResult = calculateMatches(completeProfile);

    if (userId) {
      setAgentLoading(true);
      try {
        const response = await saveProfile(userId, completeProfile);
        nextResult = response.result;
        setAgent(response.agent);
        toast.success("개인 복지 에이전트에 추천 요약을 저장했습니다.");
      } catch (error) {
        setAgent({
          userId,
          profile: completeProfile,
          recommendation: nextResult,
          summary: "Cloudflare API 연결 전 임시 분석 결과입니다. 배포 후 D1에 최소 요약만 저장됩니다.",
          updatedAt: null,
        });
        toast.warning("API 연결 실패로 브라우저에서 임시 분석했습니다.");
        console.warn(error);
      } finally {
        setAgentLoading(false);
      }
    }

    setResult(nextResult);
    setView("result");
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth" }), 100);
  };

  const askAgent = async (message: string) => {
    if (!userId) return "아이디로 먼저 개인 에이전트를 시작해 주세요.";
    setAgentLoading(true);
    try {
      const response = await sendAgentMessage(userId, message);
      setAgent(response.agent);
      if (!response.geminiConfigured) {
        toast.info("Gemini secret이 없어서 기본 안내로 응답했습니다.");
      }
      return response.reply;
    } catch (error) {
      console.warn(error);
      toast.warning("에이전트 API 연결 실패로 기본 안내를 표시합니다.");
      const service = result?.services[0];
      return service
        ? `${service.name}을(를) 우선 확인해 보세요. 신청 기관은 ${service.agency}이며, 실제 자격은 주민센터·복지로·129에서 확인해야 합니다.`
        : "기본 정보를 입력해 추천 결과를 만든 뒤 에이전트에게 질문해 주세요.";
    } finally {
      setAgentLoading(false);
    }
  };

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getAgent(userId)
      .then((response) => {
        if (!cancelled) setAgent(response.agent);
      })
      .catch(() => {
        // Vite-only local dev may not have Pages Functions running yet.
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // AI 분석 시뮬레이션
  useEffect(() => {
    if (view !== "analyzing") return;
    let idx = 0;
    const interval = setInterval(() => {
      idx++;
      setAiMsgIdx(idx);
      if (idx >= AI_MESSAGES.length - 1) {
        clearInterval(interval);
        setTimeout(() => {
          void finishAnalysis();
        }, 800);
      }
    }, 600);
    return () => clearInterval(interval);
  }, [view]);

  const goNext = () => {
    setStepDir("forward");
    if (step < STEPS.length) setStep(step + 1);
    else startAnalysis();
  };

  const goPrev = () => {
    setStepDir("backward");
    if (step > 1) setStep(step - 1);
    else setView("landing");
  };

  const startAnalysis = () => {
    if (!userId) {
      toast.info("아이디를 먼저 입력해 개인 복지 에이전트를 만들어 주세요.");
      setView("landing");
      setTimeout(() => document.getElementById("agent-login")?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
      return;
    }
    setAiMsgIdx(0);
    setView("analyzing");
  };

  const reset = () => {
    setView("landing");
    setStep(1);
    setProfile({ issues: [] });
    setResult(null);
    setExpandedCard(null);
    setShowHidden(false);
    setCheckedDocs(new Set());
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const updateProfile = (key: keyof UserProfile, value: unknown) => {
    setProfile((prev) => ({ ...prev, [key]: value }));
  };

  const toggleIssue = (val: string) => {
    setProfile((prev) => {
      const issues = prev.issues || [];
      if (val === "none") return { ...prev, issues: ["none"] };
      const filtered = issues.filter((i) => i !== "none");
      if (filtered.includes(val)) return { ...prev, issues: filtered.filter((i) => i !== val) };
      return { ...prev, issues: [...filtered, val] };
    });
  };

  const canProceed = () => {
    if (step === 1) return profile.age && profile.region;
    if (step === 2) return profile.householdType;
    if (step === 3) return profile.incomeLevel;
    if (step === 4) return profile.hasDisability !== undefined && profile.hasIllness !== undefined && profile.hasCaregiving !== undefined;
    if (step === 5) return (profile.issues?.length ?? 0) > 0;
    return true;
  };

  const copyInquiry = () => {
    if (result?.inquiryScript) {
      navigator.clipboard.writeText(result.inquiryScript);
      toast.success("문의 문장이 복사되었습니다!");
    }
  };

  // ── 랜딩 화면 ──────────────────────────────────────────────────────────────
  if (view === "landing") {
    return (
      <div className="min-h-screen bg-[#FAFAF8] font-[Noto_Sans_KR]">
        {/* 네비게이션 */}
        <nav className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-slate-100 shadow-sm">
          <div className="container flex items-center justify-between h-16">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#1E3A8A] flex items-center justify-center">
                <Heart className="w-4 h-4 text-white" />
              </div>
              <span className="font-bold text-[#1E3A8A] text-lg">국민행복 신청도우미</span>
              <Badge variant="secondary" className="text-xs bg-amber-100 text-amber-700 border-amber-200">AI</Badge>
            </div>
            <div className="hidden md:flex items-center gap-6 text-sm text-slate-600">
              <a href="#how" className="hover:text-[#1E3A8A] transition-colors">이용 방법</a>
              <a href="#features" className="hover:text-[#1E3A8A] transition-colors">주요 기능</a>
              <a href="#data" className="hover:text-[#1E3A8A] transition-colors">활용 데이터</a>
            </div>
            <Button
              onClick={startWizard}
              className="bg-[#1E3A8A] hover:bg-[#1e40af] text-white text-sm px-4 py-2"
            >
              무료로 시작하기 <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
        </nav>

        {/* 히어로 섹션 */}
        <section className="relative overflow-hidden bg-gradient-to-br from-[#1E3A8A] via-[#1e40af] to-[#1d4ed8] text-white">
          <div className="absolute inset-0 opacity-20">
            <img src={AI_IMG} alt="" className="w-full h-full object-cover" />
          </div>
          <div className="container relative z-10 py-20 lg:py-28">
            <div className="grid lg:grid-cols-2 gap-12 items-center">
              <div className="animate-fade-up">
                <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm rounded-full px-4 py-2 text-sm mb-6 border border-white/20">
                  <Zap className="w-4 h-4 text-amber-300" />
                  <span>공공데이터 기반 복지서비스 매칭 AI</span>
                </div>
                <h1 className="text-4xl lg:text-5xl font-black leading-tight mb-6">
                  내가 받을 수 있는<br />
                  <span className="text-amber-300">복지서비스</span>를<br />
                  AI가 찾아드립니다
                </h1>
                <p className="text-lg text-blue-100 mb-8 leading-relaxed">
                  복지로·공공데이터포털 데이터를 기반으로<br />
                  나의 상황에 맞는 지원제도를 찾고,<br />
                  신청까지 준비할 수 있도록 도와드립니다.
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <Button
                    onClick={startWizard}
                    size="lg"
                    className="bg-amber-400 hover:bg-amber-300 text-[#1E3A8A] font-bold text-base px-8 py-6 shadow-lg shadow-amber-400/30"
                  >
                    지금 바로 확인하기
                    <ArrowRight className="w-5 h-5 ml-2" />
                  </Button>
                  <Button
                    variant="outline"
                    size="lg"
                    className="border-white/30 text-white bg-white/10 hover:bg-white/20 text-base px-6 py-6"
                    onClick={() => document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' })}
                  >
                    이용 방법 보기
                  </Button>
                </div>
                <div className="flex items-center gap-6 mt-8 text-sm text-blue-200">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-green-400" />
                    <span>완전 무료</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-green-400" />
                    <span>민감정보 저장 없음</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-green-400" />
                    <span>3분 완성</span>
                  </div>
                </div>
              </div>
              <div className="hidden lg:block animate-slide-right">
                <div className="relative">
                  <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-6 border border-white/20 shadow-2xl">
                    <img src={HERO_IMG} alt="다양한 복지 대상자들" className="w-full rounded-xl object-cover h-64" />
                    <div className="mt-4 grid grid-cols-3 gap-3">
                      {[
                        { label: "매칭 서비스", value: "15+" },
                        { label: "지원 가구", value: "1,200만+" },
                        { label: "평균 발굴", value: "3.2개" },
                      ].map((stat) => (
                        <div key={stat.label} className="bg-white/10 rounded-lg p-3 text-center">
                          <div className="text-xl font-black text-amber-300">{stat.value}</div>
                          <div className="text-xs text-blue-200 mt-0.5">{stat.label}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {/* 플로팅 배지 */}
                  <div className="absolute -top-4 -right-4 bg-green-500 text-white rounded-xl px-3 py-2 text-xs font-bold shadow-lg animate-pulse-ring">
                    ✓ 실시간 매칭
                  </div>
                </div>
              </div>
            </div>
          </div>
          {/* 물결 구분선 */}
          <div className="absolute bottom-0 left-0 right-0">
            <svg viewBox="0 0 1440 60" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full">
              <path d="M0,30 C360,60 1080,0 1440,30 L1440,60 L0,60 Z" fill="#FAFAF8" />
            </svg>
          </div>
        </section>

        {/* 개인 에이전트 로그인 */}
        <section id="agent-login" className="bg-[#FAFAF8] py-8">
          <div className="container grid lg:grid-cols-[1fr_420px] gap-6 items-center">
            <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
              <Badge className="bg-amber-50 text-amber-700 border-amber-200 mb-3">Cloudflare + D1 + Gemini</Badge>
              <h2 className="text-2xl font-black text-[#1E3A8A] mb-2">내 복지 신청 에이전트를 저장해 두세요</h2>
              <p className="text-slate-500 leading-relaxed">
                아이디만 입력하면 추천 결과와 상담 요약이 D1에 저장되어 다시 방문해도 이어서 확인할 수 있습니다.
                주민번호, 상세 소득자료, 원문 대화는 저장하지 않습니다.
              </p>
            </div>
            <IdLogin currentUserId={userId} isLoading={loginLoading} onLogin={handleLogin} onLogout={handleLogout} />
          </div>
        </section>

        {/* 통계 배너 */}
        <section className="bg-[#FAFAF8] py-10">
          <div className="container">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              {[
                { icon: "📋", value: "500+", label: "복지서비스 DB" },
                { icon: "🏛️", value: "17개", label: "광역자치단체 커버" },
                { icon: "⚡", value: "3분", label: "평균 분석 시간" },
                { icon: "🎯", value: "92%", label: "매칭 정확도" },
              ].map((item, i) => (
                <div
                  key={item.label}
                  className="bg-white rounded-2xl p-5 text-center shadow-sm border border-slate-100 animate-fade-up"
                  style={{ animationDelay: `${i * 80}ms` }}
                >
                  <div className="text-3xl mb-2">{item.icon}</div>
                  <div className="text-2xl font-black text-[#1E3A8A]">{item.value}</div>
                  <div className="text-sm text-slate-500 mt-1">{item.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 이용 방법 */}
        <section id="how" className="py-20 bg-white">
          <div className="container">
            <div className="text-center mb-14">
              <Badge className="bg-blue-50 text-[#1E3A8A] border-blue-200 mb-4">이용 방법</Badge>
              <h2 className="text-3xl font-black text-[#1E3A8A] mb-4">3단계로 끝나는 복지 신청 준비</h2>
              <p className="text-slate-500 text-lg">복잡한 복지 정보, AI가 대신 정리해 드립니다</p>
            </div>
            <div className="grid md:grid-cols-3 gap-8">
              {[
                {
                  step: "01",
                  icon: <FileText className="w-8 h-8" />,
                  title: "상황 입력",
                  desc: "나이, 거주지, 가구형태, 소득, 건강 상황을 간단히 입력합니다. 5단계 질문, 3분이면 충분합니다.",
                  color: "bg-blue-50 text-[#1E3A8A]",
                },
                {
                  step: "02",
                  icon: <Search className="w-8 h-8" />,
                  title: "AI 매칭 분석",
                  desc: "복지로·공공데이터포털 데이터를 기반으로 신청 가능성이 높은 서비스를 점수화하여 추천합니다.",
                  color: "bg-amber-50 text-amber-700",
                },
                {
                  step: "03",
                  icon: <ClipboardList className="w-8 h-8" />,
                  title: "신청 준비 완료",
                  desc: "필요 서류 체크리스트, 신청 순서, 주민센터 문의 문장까지 한 번에 제공합니다.",
                  color: "bg-green-50 text-green-700",
                },
              ].map((item, i) => (
                <div
                  key={item.step}
                  className="relative bg-[#FAFAF8] rounded-2xl p-8 border border-slate-100 animate-fade-up"
                  style={{ animationDelay: `${i * 100}ms` }}
                >
                  <div className="text-6xl font-black text-slate-100 absolute top-4 right-6 select-none">{item.step}</div>
                  <div className={`w-14 h-14 rounded-2xl ${item.color} flex items-center justify-center mb-5`}>
                    {item.icon}
                  </div>
                  <h3 className="text-xl font-bold text-slate-800 mb-3">{item.title}</h3>
                  <p className="text-slate-500 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 주요 기능 */}
        <section id="features" className="py-20" style={{ backgroundImage: `url(${WAVE_BG})`, backgroundSize: 'cover' }}>
          <div className="container">
            <div className="text-center mb-14">
              <Badge className="bg-blue-50 text-[#1E3A8A] border-blue-200 mb-4">주요 기능</Badge>
              <h2 className="text-3xl font-black text-[#1E3A8A] mb-4">단순 챗봇이 아닙니다</h2>
              <p className="text-slate-500 text-lg">받을 수 있는 지원을 찾고, 신청에 필요한 행동까지 만들어주는<br />복지 신청 실행 에이전트입니다</p>
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                { icon: <TrendingUp className="w-6 h-6" />, title: "신청 가능성 점수화", desc: "각 복지서비스별로 0~100점 신청 가능성 점수를 산출합니다.", color: "text-[#1E3A8A]", bg: "bg-blue-50" },
                { icon: <FileText className="w-6 h-6" />, title: "서류 체크리스트", desc: "필요한 서류를 한눈에 정리하고, 발급 방법 팁도 제공합니다.", color: "text-green-700", bg: "bg-green-50" },
                { icon: <MessageSquare className="w-6 h-6" />, title: "문의 문장 생성", desc: "주민센터에 전화하거나 방문할 때 쓸 수 있는 문장을 자동 생성합니다.", color: "text-amber-700", bg: "bg-amber-50" },
                { icon: <AlertCircle className="w-6 h-6" />, title: "사각지대 발굴", desc: "본인이 몰랐던 숨겨진 지원제도까지 추가로 추천합니다.", color: "text-red-700", bg: "bg-red-50" },
                { icon: <Building2 className="w-6 h-6" />, title: "신청 기관 안내", desc: "어디에 가서 신청해야 하는지 기관별로 명확히 안내합니다.", color: "text-purple-700", bg: "bg-purple-50" },
                { icon: <Shield className="w-6 h-6" />, title: "민감정보 최소 저장", desc: "아이디와 비민감 선택값, 추천 요약만 저장하고 원문 대화는 저장하지 않습니다.", color: "text-slate-700", bg: "bg-slate-50" },
              ].map((feat, i) => (
                <div
                  key={feat.title}
                  className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm welfare-card animate-fade-up"
                  style={{ animationDelay: `${i * 80}ms` }}
                >
                  <div className={`w-12 h-12 rounded-xl ${feat.bg} ${feat.color} flex items-center justify-center mb-4`}>
                    {feat.icon}
                  </div>
                  <h3 className="font-bold text-slate-800 mb-2">{feat.title}</h3>
                  <p className="text-sm text-slate-500 leading-relaxed">{feat.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 활용 데이터 */}
        <section id="data" className="py-20 bg-white">
          <div className="container">
            <div className="text-center mb-14">
              <Badge className="bg-blue-50 text-[#1E3A8A] border-blue-200 mb-4">활용 데이터</Badge>
              <h2 className="text-3xl font-black text-[#1E3A8A] mb-4">신뢰할 수 있는 공공데이터 기반</h2>
            </div>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                { src: "🏛️", name: "복지로", desc: "복지서비스 정보 및 신청 기준 데이터", url: "https://www.bokjiro.go.kr" },
                { src: "📊", name: "공공데이터포털", desc: "복지·사회보장 공개 데이터셋", url: "https://www.data.go.kr" },
                { src: "🏥", name: "사회서비스 전자바우처", desc: "지역별 복지시설·제공기관 데이터", url: "https://www.socialservice.or.kr" },
                { src: "📈", name: "통계청 KOSIS", desc: "지역 인구·가구·고령화·1인가구 통계", url: "https://kosis.kr" },
                { src: "🏢", name: "보건복지부", desc: "복지정책 및 지원기준 공시 데이터", url: "https://www.mohw.go.kr" },
                { src: "🔍", name: "국민건강보험공단", desc: "장기요양·의료급여 기준 데이터", url: "https://www.nhis.or.kr" },
              ].map((d) => (
                <div key={d.name} className="flex items-start gap-4 p-4 rounded-xl border border-slate-100 bg-[#FAFAF8] hover:border-blue-200 transition-colors">
                  <div className="text-3xl">{d.src}</div>
                  <div>
                    <div className="font-semibold text-slate-800">{d.name}</div>
                    <div className="text-sm text-slate-500 mt-0.5">{d.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA 섹션 */}
        <section className="py-20 bg-gradient-to-br from-[#1E3A8A] to-[#1d4ed8] text-white">
          <div className="container text-center">
            <h2 className="text-3xl font-black mb-4">지금 바로 내 복지서비스를 확인하세요</h2>
            <p className="text-blue-200 text-lg mb-8">3분이면 충분합니다. 아이디만으로 개인 복지 에이전트를 시작하세요.</p>
            <Button
              onClick={() => { startWizard(); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              size="lg"
              className="bg-amber-400 hover:bg-amber-300 text-[#1E3A8A] font-bold text-lg px-10 py-7 shadow-xl shadow-amber-400/30"
            >
              무료로 시작하기
              <ArrowRight className="w-5 h-5 ml-2" />
            </Button>
          </div>
        </section>

        {/* 푸터 */}
        <footer className="bg-slate-900 text-slate-400 py-10">
          <div className="container">
            <div className="flex flex-col md:flex-row justify-between items-start gap-6">
              <div>
                <div className="flex items-center gap-2 mb-3">
                  <div className="w-7 h-7 rounded-lg bg-[#1E3A8A] flex items-center justify-center">
                    <Heart className="w-3.5 h-3.5 text-white" />
                  </div>
                  <span className="font-bold text-white">국민행복 신청도우미 AI</span>
                </div>
                <p className="text-sm leading-relaxed max-w-sm">
                  공공데이터 기반 복지서비스 매칭 + 신청 실행 보조 + 사각지대 발굴 서비스입니다.<br />
                  본 서비스는 데모 버전으로, 실제 신청 결과와 다를 수 있습니다.
                </p>
              </div>
              <div className="text-sm space-y-1">
                <div className="text-white font-medium mb-2">관련 기관</div>
                <a href="https://www.bokjiro.go.kr" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-white transition-colors">
                  복지로 <ExternalLink className="w-3 h-3" />
                </a>
                <a href="https://www.data.go.kr" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-white transition-colors">
                  공공데이터포털 <ExternalLink className="w-3 h-3" />
                </a>
                <a href="tel:129" className="flex items-center gap-1 hover:text-white transition-colors">
                  <Phone className="w-3 h-3" /> 보건복지상담센터 129
                </a>
              </div>
            </div>
            <div className="border-t border-slate-800 mt-8 pt-6 text-xs text-center">
              © 2025 국민행복 신청도우미 AI (CareApply AI) — 데모 서비스
            </div>
          </div>
        </footer>
      </div>
    );
  }

  // ── 입력 마법사 ─────────────────────────────────────────────────────────────
  if (view === "wizard") {
    const progress = ((step - 1) / STEPS.length) * 100;

    return (
      <div className="min-h-screen bg-[#FAFAF8] font-[Noto_Sans_KR]">
        {/* 상단 헤더 */}
        <div className="bg-white border-b border-slate-100 sticky top-0 z-40 shadow-sm">
          <div className="container">
            <div className="flex items-center justify-between h-14">
              <button onClick={() => setView("landing")} className="flex items-center gap-2 text-slate-500 hover:text-[#1E3A8A] transition-colors text-sm">
                <ChevronLeft className="w-4 h-4" />
                <span className="hidden sm:inline">처음으로</span>
              </button>
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-md bg-[#1E3A8A] flex items-center justify-center">
                  <Heart className="w-3 h-3 text-white" />
                </div>
                <span className="font-bold text-[#1E3A8A] text-sm">국민행복 신청도우미</span>
              </div>
              <div className="text-sm text-slate-400 font-medium">{step} / {STEPS.length}</div>
            </div>
            <Progress value={progress} className="h-1 rounded-none" />
          </div>
        </div>

        <div className="container py-8 max-w-2xl mx-auto">
          {/* 스텝 인디케이터 */}
          <div className="flex items-center justify-center gap-2 mb-8 overflow-x-auto pb-2">
            {STEPS.map((s, i) => (
              <div key={s.id} className="flex items-center gap-1">
                <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  s.id === step
                    ? "bg-[#1E3A8A] text-white shadow-md"
                    : s.id < step
                    ? "bg-green-100 text-green-700"
                    : "bg-slate-100 text-slate-400"
                }`}>
                  <span>{s.id < step ? "✓" : s.icon}</span>
                  <span className="hidden sm:inline">{s.label}</span>
                </div>
                {i < STEPS.length - 1 && <ChevronRight className="w-3 h-3 text-slate-300 flex-shrink-0" />}
              </div>
            ))}
          </div>

          {/* 스텝 콘텐츠 */}
          <div className={`animate-${stepDir === "forward" ? "slide-right" : "slide-left"}`} key={step}>
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-8">
              {/* 스텝 1: 기본 정보 */}
              {step === 1 && (
                <div>
                  <div className="mb-6">
                    <div className="text-3xl mb-2">👤</div>
                    <h2 className="text-2xl font-black text-[#1E3A8A] mb-1">기본 정보를 알려주세요</h2>
                    <p className="text-slate-500">나이와 거주 지역을 입력해 주세요.</p>
                  </div>
                  <div className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-2">나이 <span className="text-red-500">*</span></label>
                      <div className="flex items-center gap-3">
                        <input
                          type="number"
                          min={1} max={120}
                          value={profile.age || ""}
                          onChange={(e) => updateProfile("age", Number(e.target.value))}
                          placeholder="예: 67"
                          className="w-32 px-4 py-3 rounded-xl border border-slate-200 text-lg font-bold text-center focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]/30 focus:border-[#1E3A8A]"
                        />
                        <span className="text-slate-500">세</span>
                        {profile.age && (
                          <span className="text-sm text-[#1E3A8A] bg-blue-50 px-3 py-1 rounded-full font-medium">
                            {profile.age >= 65 ? "어르신" : profile.age <= 34 ? "청년" : profile.age <= 18 ? "청소년" : "중장년"}
                          </span>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-2">거주 지역 <span className="text-red-500">*</span></label>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {REGIONS.map((r) => (
                          <button
                            key={r}
                            onClick={() => updateProfile("region", r)}
                            className={`px-2 py-2 rounded-lg text-xs font-medium border transition-all ${
                              profile.region === r
                                ? "bg-[#1E3A8A] text-white border-[#1E3A8A] shadow-md"
                                : "bg-white text-slate-600 border-slate-200 hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
                            }`}
                          >
                            {r.replace("특별시", "").replace("광역시", "").replace("특별자치시", "").replace("특별자치도", "").replace("도", "")}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* 스텝 2: 가구 상황 */}
              {step === 2 && (
                <div>
                  <div className="mb-6">
                    <div className="text-3xl mb-2">🏠</div>
                    <h2 className="text-2xl font-black text-[#1E3A8A] mb-1">가구 상황을 알려주세요</h2>
                    <p className="text-slate-500">현재 함께 사는 가족 구성을 선택해 주세요.</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {HOUSEHOLD_TYPES.map((h) => (
                      <button
                        key={h.value}
                        onClick={() => updateProfile("householdType", h.value)}
                        className={`p-4 rounded-xl border-2 text-left transition-all ${
                          profile.householdType === h.value
                            ? "border-[#1E3A8A] bg-blue-50 shadow-md"
                            : "border-slate-200 bg-white hover:border-blue-300"
                        }`}
                      >
                        <div className="font-semibold text-slate-800">{h.label}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 스텝 3: 소득 수준 */}
              {step === 3 && (
                <div>
                  <div className="mb-6">
                    <div className="text-3xl mb-2">💰</div>
                    <h2 className="text-2xl font-black text-[#1E3A8A] mb-1">소득 수준을 알려주세요</h2>
                    <p className="text-slate-500">가구 전체 월 소득을 기준으로 선택해 주세요.<br /><span className="text-xs text-slate-400">정확하지 않아도 됩니다. 대략적인 수준으로 선택해 주세요.</span></p>
                  </div>
                  <div className="space-y-3">
                    {INCOME_LEVELS.map((inc) => (
                      <button
                        key={inc.value}
                        onClick={() => updateProfile("incomeLevel", inc.value)}
                        className={`w-full p-4 rounded-xl border-2 text-left transition-all ${
                          profile.incomeLevel === inc.value
                            ? "border-[#1E3A8A] bg-blue-50 shadow-md"
                            : "border-slate-200 bg-white hover:border-blue-300"
                        }`}
                      >
                        <div className="font-semibold text-slate-800">{inc.label}</div>
                        <div className="text-sm text-slate-500 mt-0.5">{inc.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 스텝 4: 건강·돌봄 */}
              {step === 4 && (
                <div>
                  <div className="mb-6">
                    <div className="text-3xl mb-2">❤️</div>
                    <h2 className="text-2xl font-black text-[#1E3A8A] mb-1">건강·돌봄 상황을 알려주세요</h2>
                    <p className="text-slate-500">해당하는 항목을 모두 선택해 주세요.</p>
                  </div>
                  <div className="space-y-4">
                    {[
                      { key: "hasDisability" as const, label: "장애 등록 여부", desc: "장애인등록증이 있거나 장애 판정을 받은 경우", icon: "♿" },
                      { key: "hasIllness" as const, label: "만성질환·중증질환 여부", desc: "암, 심장질환, 뇌졸중, 희귀질환 등 장기 치료 중인 경우", icon: "🏥" },
                      { key: "hasCaregiving" as const, label: "가족 돌봄 여부", desc: "노인, 장애인, 아동 등 가족을 돌보고 있는 경우", icon: "🤝" },
                    ].map((item) => (
                      <div key={item.key} className="p-4 rounded-xl border border-slate-200 bg-white">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-start gap-3">
                            <span className="text-2xl">{item.icon}</span>
                            <div>
                              <div className="font-semibold text-slate-800">{item.label}</div>
                              <div className="text-sm text-slate-500 mt-0.5">{item.desc}</div>
                            </div>
                          </div>
                          <div className="flex gap-2 flex-shrink-0">
                            <button
                              onClick={() => updateProfile(item.key, true)}
                              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                                profile[item.key] === true
                                  ? "bg-[#1E3A8A] text-white shadow-sm"
                                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                              }`}
                            >예</button>
                            <button
                              onClick={() => updateProfile(item.key, false)}
                              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                                profile[item.key] === false
                                  ? "bg-slate-700 text-white shadow-sm"
                                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                              }`}
                            >아니요</button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 스텝 5: 어려운 점 */}
              {step === 5 && (
                <div>
                  <div className="mb-6">
                    <div className="text-3xl mb-2">🆘</div>
                    <h2 className="text-2xl font-black text-[#1E3A8A] mb-1">현재 어려운 점을 알려주세요</h2>
                    <p className="text-slate-500">해당하는 항목을 모두 선택해 주세요. (복수 선택 가능)</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {ISSUE_OPTIONS.map((opt) => {
                      const selected = profile.issues?.includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          onClick={() => toggleIssue(opt.value)}
                          className={`p-4 rounded-xl border-2 text-left transition-all flex items-center gap-3 ${
                            selected
                              ? opt.value === "none"
                                ? "border-slate-500 bg-slate-50 shadow-md"
                                : "border-[#1E3A8A] bg-blue-50 shadow-md"
                              : "border-slate-200 bg-white hover:border-blue-300"
                          }`}
                        >
                          <span className="text-2xl">{opt.icon}</span>
                          <span className="font-semibold text-slate-800">{opt.label}</span>
                          {selected && <CheckCircle2 className="w-4 h-4 text-[#1E3A8A] ml-auto" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 네비게이션 버튼 */}
          <div className="flex justify-between mt-6">
            <Button variant="outline" onClick={goPrev} className="border-slate-200 text-slate-600">
              <ChevronLeft className="w-4 h-4 mr-1" />
              이전
            </Button>
            <Button
              onClick={goNext}
              disabled={!canProceed()}
              className="bg-[#1E3A8A] hover:bg-[#1e40af] text-white px-8 disabled:opacity-40"
            >
              {step === STEPS.length ? (
                <>
                  <Zap className="w-4 h-4 mr-2" />
                  AI 분석 시작
                </>
              ) : (
                <>
                  다음
                  <ChevronRight className="w-4 h-4 ml-1" />
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  // ── AI 분석 중 화면 ─────────────────────────────────────────────────────────
  if (view === "analyzing") {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#1E3A8A] via-[#1e40af] to-[#1d4ed8] flex items-center justify-center font-[Noto_Sans_KR]">
        <div className="absolute inset-0 opacity-10">
          <img src={AI_IMG} alt="" className="w-full h-full object-cover" />
        </div>
        <div className="relative z-10 text-center text-white max-w-md px-6">
          <div className="w-24 h-24 rounded-full bg-white/10 backdrop-blur-sm border border-white/20 flex items-center justify-center mx-auto mb-8 animate-pulse-ring">
            <div className="text-4xl">🤖</div>
          </div>
          <h2 className="text-2xl font-black mb-2">AI가 분석 중입니다</h2>
          <p className="text-blue-200 mb-8">공공데이터를 기반으로 맞춤 복지서비스를 찾고 있습니다</p>

          <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-6 border border-white/20 mb-6">
            <div className="space-y-3">
              {AI_MESSAGES.map((msg, i) => (
                <div
                  key={msg}
                  className={`flex items-center gap-3 text-sm transition-all duration-300 ${
                    i < aiMsgIdx ? "text-green-300" : i === aiMsgIdx ? "text-white" : "text-white/30"
                  }`}
                >
                  {i < aiMsgIdx ? (
                    <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0" />
                  ) : i === aiMsgIdx ? (
                    <div className="flex gap-0.5 flex-shrink-0">
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-300 typing-dot" />
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-300 typing-dot" />
                      <div className="w-1.5 h-1.5 rounded-full bg-amber-300 typing-dot" />
                    </div>
                  ) : (
                    <Circle className="w-4 h-4 flex-shrink-0" />
                  )}
                  <span>{msg}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="w-full bg-white/20 rounded-full h-2">
            <div
              className="bg-amber-400 h-2 rounded-full transition-all duration-500"
              style={{ width: `${(aiMsgIdx / (AI_MESSAGES.length - 1)) * 100}%` }}
            />
          </div>
          <div className="text-blue-200 text-sm mt-3">{Math.round((aiMsgIdx / (AI_MESSAGES.length - 1)) * 100)}% 완료</div>
        </div>
      </div>
    );
  }

  // ── 결과 화면 ───────────────────────────────────────────────────────────────
  if (view === "result" && result) {
    return (
      <div ref={resultRef} className="min-h-screen bg-[#FAFAF8] font-[Noto_Sans_KR]">
        {/* 결과 헤더 */}
        <div className="bg-gradient-to-r from-[#1E3A8A] to-[#1d4ed8] text-white">
          <div className="container py-10">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div className="animate-fade-up">
                <div className="flex items-center gap-2 mb-3">
                  <CheckCircle2 className="w-5 h-5 text-green-400" />
                  <span className="text-blue-200 text-sm">AI 분석 완료</span>
                </div>
                <h1 className="text-3xl font-black mb-2">
                  {profile.age}세 {profile.region?.replace("특별시","").replace("광역시","").replace("도","")} 거주자에게<br />
                  <span className="text-amber-300">{result.totalFound}개</span>의 복지서비스를 찾았습니다
                </h1>
                {result.urgentCount > 0 && (
                  <div className="flex items-center gap-2 mt-3 bg-red-500/20 border border-red-400/30 rounded-lg px-4 py-2 w-fit">
                    <AlertCircle className="w-4 h-4 text-red-300" />
                    <span className="text-sm text-red-200 font-medium">즉시 신청 권장 서비스 {result.urgentCount}개 포함</span>
                  </div>
                )}
              </div>
              <div className="flex gap-3 flex-wrap">
                <Button
                  variant="outline"
                  onClick={reset}
                  className="border-white/30 text-white bg-white/10 hover:bg-white/20"
                >
                  다시 분석하기
                </Button>
              </div>
            </div>

            {/* 요약 통계 */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
              {[
                { label: "발견된 서비스", value: `${result.totalFound}개`, icon: "🎯" },
                { label: "평균 매칭 점수", value: `${result.stats.avgScore}점`, icon: "📊" },
                { label: "주요 지원 분야", value: result.stats.topCategory, icon: "🏆" },
                { label: "예상 지원액", value: result.stats.estimatedBenefit, icon: "💰" },
              ].map((stat) => (
                <div key={stat.label} className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/20">
                  <div className="text-xl mb-1">{stat.icon}</div>
                  <div className="text-lg font-black text-amber-300">{stat.value}</div>
                  <div className="text-xs text-blue-200 mt-0.5">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="container py-10">
          <div className="grid lg:grid-cols-3 gap-8">
            {/* 메인: 복지서비스 카드 */}
            <div className="lg:col-span-2 space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-black text-[#1E3A8A]">추천 복지서비스</h2>
                <Badge className="bg-blue-50 text-[#1E3A8A] border-blue-200">우선순위 순</Badge>
              </div>

              {result.services.map((service, i) => (
                <div
                  key={service.id}
                  className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden welfare-card animate-fade-up"
                  style={{ animationDelay: `${i * 80}ms` }}
                >
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2 flex-wrap">
                          <Badge
                            className="text-xs text-white"
                            style={{ backgroundColor: service.categoryColor }}
                          >
                            {service.category}
                          </Badge>
                          {service.priority === "urgent" && (
                            <Badge className="text-xs bg-red-100 text-red-700 border-red-200">
                              🚨 즉시 신청
                            </Badge>
                          )}
                          {service.priority === "high" && (
                            <Badge className="text-xs bg-amber-100 text-amber-700 border-amber-200">
                              ⭐ 우선 추천
                            </Badge>
                          )}
                        </div>
                        <h3 className="font-bold text-slate-800 text-lg leading-tight">{service.name}</h3>
                        <p className="text-sm text-slate-500 mt-1">{service.description}</p>
                      </div>
                      <ScoreGauge score={service.score} size={64} />
                    </div>

                    <div className="grid grid-cols-2 gap-3 mt-4">
                      <div className="bg-slate-50 rounded-lg p-3">
                        <div className="text-xs text-slate-400 mb-1">지원 내용</div>
                        <div className="text-sm font-semibold text-slate-700">{service.benefit}</div>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-3">
                        <div className="text-xs text-slate-400 mb-1">신청 기관</div>
                        <div className="text-sm font-semibold text-slate-700">{service.agency}</div>
                      </div>
                    </div>

                    <button
                      onClick={() => setExpandedCard(expandedCard === service.id ? null : service.id)}
                      className="flex items-center gap-1 text-sm text-[#1E3A8A] font-medium mt-4 hover:text-blue-700 transition-colors"
                    >
                      {expandedCard === service.id ? (
                        <><ChevronUp className="w-4 h-4" /> 상세 정보 접기</>
                      ) : (
                        <><ChevronDown className="w-4 h-4" /> 상세 정보 보기</>
                      )}
                    </button>
                  </div>

                  {/* 확장 상세 */}
                  {expandedCard === service.id && (
                    <div className="border-t border-slate-100 p-5 bg-slate-50 animate-fade-up">
                      <div className="grid md:grid-cols-2 gap-4">
                        <div>
                          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">신청 자격</div>
                          <p className="text-sm text-slate-700">{service.eligibility}</p>
                        </div>
                        <div>
                          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">신청 방법</div>
                          <p className="text-sm text-slate-700">{service.applicationMethod}</p>
                        </div>
                        <div className="md:col-span-2">
                          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">필요 서류</div>
                          <div className="flex flex-wrap gap-2">
                            {service.requiredDocs.map((doc) => (
                              <span key={doc} className="bg-white border border-slate-200 text-slate-700 text-xs px-2.5 py-1 rounded-lg">
                                📄 {doc}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <a
                        href={service.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 mt-4 text-sm text-[#1E3A8A] font-medium bg-blue-50 hover:bg-blue-100 px-4 py-2 rounded-lg transition-colors"
                      >
                        <ExternalLink className="w-4 h-4" />
                        복지로에서 신청하기
                      </a>
                    </div>
                  )}
                </div>
              ))}

              {/* 숨겨진 서비스 */}
              {result.hiddenServices.length > 0 && (
                <div>
                  <button
                    onClick={() => setShowHidden(!showHidden)}
                    className="w-full py-4 rounded-2xl border-2 border-dashed border-slate-200 text-slate-500 hover:border-[#1E3A8A] hover:text-[#1E3A8A] transition-all flex items-center justify-center gap-2 font-medium"
                  >
                    <Star className="w-4 h-4" />
                    {showHidden ? "숨기기" : `놓칠 수 있는 추가 서비스 ${result.hiddenServices.length}개 더 보기`}
                    {showHidden ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {showHidden && (
                    <div className="mt-4 space-y-3">
                      {result.hiddenServices.map((service, i) => (
                        <div
                          key={service.id}
                          className="bg-white rounded-xl border border-slate-100 p-4 animate-fade-up"
                          style={{ animationDelay: `${i * 60}ms` }}
                        >
                          <div className="flex items-center justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-2 mb-1">
                                <Badge className="text-xs text-white" style={{ backgroundColor: service.categoryColor }}>
                                  {service.category}
                                </Badge>
                              </div>
                              <div className="font-semibold text-slate-800">{service.name}</div>
                              <div className="text-sm text-slate-500 mt-0.5">{service.benefit}</div>
                            </div>
                            <ScoreGauge score={service.score} size={48} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 사이드바 */}
            <div className="space-y-6">
              {userId && (
                <PersonalAgent
                  userId={userId}
                  agent={agent || { userId, profile: profile as UserProfile, recommendation: result, summary: "방금 생성한 임시 추천 결과입니다.", updatedAt: null }}
                  isLoading={agentLoading}
                  onAsk={askAgent}
                />
              )}

              {/* 서류 체크리스트 */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
                <div className="flex items-center gap-2 mb-4">
                  <ClipboardList className="w-5 h-5 text-[#1E3A8A]" />
                  <h3 className="font-black text-[#1E3A8A]">서류 체크리스트</h3>
                </div>
                <p className="text-xs text-slate-400 mb-4">추천 서비스 신청에 필요한 서류 목록입니다.</p>
                <div className="space-y-3">
                  {result.checklist.map((item, i) => (
                    <div
                      key={item.id}
                      className="animate-fade-up"
                      style={{ animationDelay: `${i * 60}ms` }}
                    >
                      <button
                        onClick={() => {
                          const next = new Set(checkedDocs);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          setCheckedDocs(next);
                        }}
                        className="w-full flex items-start gap-3 text-left group"
                      >
                        <div className={`w-5 h-5 rounded-md border-2 flex-shrink-0 mt-0.5 flex items-center justify-center transition-all ${
                          checkedDocs.has(item.id)
                            ? "bg-green-500 border-green-500"
                            : "border-slate-300 group-hover:border-[#1E3A8A]"
                        }`}>
                          {checkedDocs.has(item.id) && (
                            <CheckCircle2 className="w-3 h-3 text-white animate-checkmark" />
                          )}
                        </div>
                        <div>
                          <div className={`text-sm font-medium ${checkedDocs.has(item.id) ? "line-through text-slate-400" : "text-slate-700"}`}>
                            {item.doc}
                          </div>
                          {item.tip && (
                            <div className="text-xs text-slate-400 mt-0.5">{item.tip}</div>
                          )}
                        </div>
                      </button>
                    </div>
                  ))}
                </div>
                {checkedDocs.size > 0 && (
                  <div className="mt-4 bg-green-50 rounded-lg p-3 text-sm text-green-700 font-medium">
                    ✓ {checkedDocs.size}개 준비 완료 / {result.checklist.length}개
                  </div>
                )}
              </div>

              {/* 주민센터 문의 문장 */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
                <div className="flex items-center gap-2 mb-4">
                  <MessageSquare className="w-5 h-5 text-amber-600" />
                  <h3 className="font-black text-slate-800">주민센터 문의 문장</h3>
                </div>
                <p className="text-xs text-slate-400 mb-3">방문 또는 전화 시 아래 문장을 사용해 보세요.</p>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-slate-700 leading-relaxed">
                  <TypingText text={result.inquiryScript} delay={300} />
                </div>
                <Button
                  onClick={copyInquiry}
                  variant="outline"
                  className="w-full mt-3 border-amber-200 text-amber-700 hover:bg-amber-50"
                >
                  <Copy className="w-4 h-4 mr-2" />
                  문장 복사하기
                </Button>
              </div>

              {/* 신청 순서 안내 */}
              <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
                <div className="flex items-center gap-2 mb-4">
                  <MapPin className="w-5 h-5 text-[#1E3A8A]" />
                  <h3 className="font-black text-slate-800">신청 순서 안내</h3>
                </div>
                <ol className="space-y-3">
                  {[
                    { step: "1", text: "서류 체크리스트 확인 및 준비", icon: "📋" },
                    { step: "2", text: "주민센터(행정복지센터) 방문 또는 복지로 접속", icon: "🏛️" },
                    { step: "3", text: "복지서비스 신청서 작성 및 제출", icon: "✍️" },
                    { step: "4", text: "소득·재산 조사 및 자격 확인 (2~4주)", icon: "🔍" },
                    { step: "5", text: "결과 통보 및 급여·서비스 수령", icon: "✅" },
                  ].map((item) => (
                    <li key={item.step} className="flex items-start gap-3">
                      <div className="w-6 h-6 rounded-full bg-[#1E3A8A] text-white text-xs font-bold flex items-center justify-center flex-shrink-0 mt-0.5">
                        {item.step}
                      </div>
                      <div className="text-sm text-slate-700 flex items-center gap-1.5">
                        <span>{item.icon}</span>
                        <span>{item.text}</span>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="mt-4 bg-blue-50 rounded-lg p-3 flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#1E3A8A]" />
                  <div className="text-sm">
                    <span className="font-semibold text-[#1E3A8A]">보건복지상담센터 129</span>
                    <span className="text-slate-500 ml-1">무료 전화 상담</span>
                  </div>
                </div>
              </div>

              {/* 다시 분석 */}
              <Button
                onClick={reset}
                variant="outline"
                className="w-full border-slate-200 text-slate-600 hover:border-[#1E3A8A] hover:text-[#1E3A8A]"
              >
                다른 조건으로 다시 분석하기
              </Button>
            </div>
          </div>
        </div>

        {/* 결과 푸터 */}
        <div className="bg-slate-900 text-slate-400 py-6 mt-10">
          <div className="container text-center text-sm">
            <p>본 결과는 입력하신 정보를 기반으로 한 예비 분석이며, 실제 지원 자격은 담당 기관의 심사를 통해 결정됩니다.</p>
            <p className="mt-1">정확한 신청 자격 확인은 <strong className="text-white">주민센터 방문</strong> 또는 <strong className="text-white">복지로(bokjiro.go.kr)</strong>를 이용해 주세요.</p>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
