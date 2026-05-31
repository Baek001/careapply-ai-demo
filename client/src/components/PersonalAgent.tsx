import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Bot, MessageSquare, Sparkles } from "lucide-react";
import type { AgentRecord } from "@shared/api";

interface PersonalAgentProps {
  userId: string;
  agent: AgentRecord | null;
  isLoading?: boolean;
  onAsk: (message: string) => Promise<string>;
}

export function PersonalAgent({ userId, agent, isLoading, onAsk }: PersonalAgentProps) {
  const [message, setMessage] = useState("추천받은 복지서비스를 어떤 순서로 준비하면 좋을까요?");
  const [reply, setReply] = useState<string>("");
  const [asking, setAsking] = useState(false);

  const ask = async () => {
    const text = message.trim();
    if (!text) return;
    setAsking(true);
    try {
      const answer = await onAsk(text);
      setReply(answer);
    } finally {
      setAsking(false);
    }
  };

  const topServices = agent?.recommendation?.services?.slice(0, 3) || [];

  return (
    <div className="bg-white rounded-2xl border border-blue-100 shadow-sm p-6">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 rounded-xl bg-[#1E3A8A] text-white flex items-center justify-center">
          <Bot className="w-4 h-4" />
        </div>
        <div>
          <h3 className="font-black text-[#1E3A8A]">{userId}님의 개인 복지 에이전트</h3>
          <p className="text-xs text-slate-400">Gemini 기반 신청 준비 보조 · 최종 판정 아님</p>
        </div>
      </div>

      <div className="rounded-xl bg-blue-50 border border-blue-100 p-4 mb-4">
        <div className="flex items-center gap-2 text-sm font-bold text-[#1E3A8A] mb-2">
          <Sparkles className="w-4 h-4" /> 저장된 상담 요약
        </div>
        <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
          {agent?.summary || "기본 정보를 입력하면 개인 에이전트 요약이 저장됩니다."}
        </p>
      </div>

      {topServices.length > 0 && (
        <div className="mb-4 space-y-2">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">우선 확인 서비스</div>
          {topServices.map((service) => (
            <div key={service.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2">
              <span className="text-sm font-semibold text-slate-700">{service.name}</span>
              <Badge className="bg-amber-50 text-amber-700 border-amber-200">{service.score}점</Badge>
            </div>
          ))}
        </div>
      )}

      <div className="space-y-3">
        <Textarea
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          className="min-h-24 rounded-xl"
          maxLength={1000}
          placeholder="에이전트에게 신청 준비 관련 질문을 해보세요."
        />
        <Button onClick={ask} disabled={isLoading || asking || !message.trim()} className="w-full bg-[#1E3A8A] hover:bg-[#1e40af] text-white">
          <MessageSquare className="w-4 h-4 mr-2" />
          {asking ? "에이전트 답변 생성 중..." : "에이전트에게 물어보기"}
        </Button>
      </div>

      {reply && (
        <div className="mt-4 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
          {reply}
        </div>
      )}

      <p className="text-xs text-slate-400 mt-4 leading-relaxed">
        안전 원칙: 원문 대화와 민감정보는 저장하지 않고, 실제 지원 자격은 공식 기관에서 확인합니다.
      </p>
    </div>
  );
}
