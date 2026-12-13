import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";

interface OnboardingPageProps {
  onComplete: () => void;
  isSubmitting: boolean;
}

const HIGHLIGHTS = [
  {
    title: "Acompanhe o dia",
    description: "Veja seus hábitos previstos e marque o que já concluiu.",
  },
  {
    title: "Ganhe pontos",
    description: "Cada realização vira ponto e ajuda a manter sua sequência.",
  },
  {
    title: "Evolua no ritmo",
    description: "Sem pressão: o app mostra seu progresso e o que ainda falta.",
  },
];

export function OnboardingPage({
  onComplete,
  isSubmitting,
}: OnboardingPageProps) {
  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold text-content">
          Bem-vindo ao Habit App
        </h2>
        <p className="text-sm text-content-muted">
          Três passos rápidos para começar a acompanhar seus hábitos.
        </p>
      </div>

      <ul className="flex flex-col gap-3">
        {HIGHLIGHTS.map((highlight, index) => (
          <li key={highlight.title} className="flex gap-3">
            <span
              aria-hidden="true"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-content"
            >
              {index + 1}
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium text-content">
                {highlight.title}
              </span>
              <span className="text-sm text-content-muted">
                {highlight.description}
              </span>
            </div>
          </li>
        ))}
      </ul>

      <Button
        type="button"
        onClick={onComplete}
        disabled={isSubmitting}
        fullWidth
      >
        {isSubmitting ? "Salvando..." : "Começar agora"}
      </Button>
    </Card>
  );
}
