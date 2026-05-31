import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Shield, UserRound } from "lucide-react";

interface IdLoginProps {
  currentUserId?: string;
  isLoading?: boolean;
  onLogin: (userId: string) => void | Promise<void>;
  onLogout?: () => void;
}

export function IdLogin({ currentUserId, isLoading, onLogin, onLogout }: IdLoginProps) {
  const [userId, setUserId] = useState(currentUserId || "");
  const isLoggedIn = Boolean(currentUserId);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const normalized = userId.trim();
    if (!normalized) return;
    await onLogin(normalized);
  };

  return (
    <div className="rounded-2xl border border-blue-100 bg-white/95 p-5 shadow-lg shadow-blue-950/10">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <Badge className="bg-blue-50 text-[#1E3A8A] border-blue-200 mb-2">개인 복지 에이전트</Badge>
          <h3 className="text-lg font-black text-slate-900">아이디만 입력하고 이어서 상담하세요</h3>
          <p className="text-sm text-slate-500 mt-1">비밀번호 없이 아이디별 추천 요약만 저장합니다.</p>
        </div>
        <div className="w-11 h-11 rounded-2xl bg-[#1E3A8A] text-white flex items-center justify-center flex-shrink-0">
          <UserRound className="w-5 h-5" />
        </div>
      </div>

      {isLoggedIn ? (
        <div className="space-y-3">
          <div className="rounded-xl bg-blue-50 border border-blue-100 px-4 py-3 text-sm text-[#1E3A8A] font-semibold">
            {currentUserId}님의 개인 에이전트가 준비되었습니다.
          </div>
          <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5"><Shield className="w-3.5 h-3.5" /> 민감정보·원문대화 미저장</span>
            {onLogout && (
              <button onClick={onLogout} className="text-slate-400 hover:text-slate-700 underline underline-offset-2">
                다른 아이디
              </button>
            )}
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <Input
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            placeholder="예: care-user-01"
            className="h-11 rounded-xl"
            autoComplete="username"
          />
          <Button type="submit" disabled={isLoading || userId.trim().length < 2} className="w-full bg-[#1E3A8A] hover:bg-[#1e40af] text-white">
            {isLoading ? "에이전트 불러오는 중..." : "내 에이전트 시작하기"}
          </Button>
          <p className="text-xs text-slate-400 leading-relaxed">
            영문·숫자·-·_ 아이디만 사용합니다. 실제 자격 판정은 복지로/주민센터/129에서 확인해야 합니다.
          </p>
        </form>
      )}
    </div>
  );
}
