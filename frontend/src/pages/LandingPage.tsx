import type { ReactNode } from "react";
import { AnimatedContent } from "../components/ui";
import { ArchitectureSection } from "../components/landing/ArchitectureSection";
import { CapabilitiesSection } from "../components/landing/CapabilitiesSection";
import { ClosingCtaSection } from "../components/landing/ClosingCtaSection";
import { EvaluationSection } from "../components/landing/EvaluationSection";
import { FaqSection } from "../components/landing/FaqSection";
import { HeroSection } from "../components/landing/HeroSection";
import { HowItWorksSection } from "../components/landing/HowItWorksSection";
import { ProblemSolutionSection } from "../components/landing/ProblemSolutionSection";
import { ProductPreviewSection } from "../components/landing/ProductPreviewSection";
import { SecuritySection } from "../components/landing/SecuritySection";
import { WorkedExampleSection } from "../components/landing/WorkedExampleSection";

function Reveal({ children }: { children: ReactNode }) {
  return (
    <AnimatedContent distance={44} duration={0.9} threshold={0.08}>
      {children}
    </AnimatedContent>
  );
}

export function LandingPage() {
  return (
    <>
      <HeroSection />
      <Reveal>
        <ProblemSolutionSection />
      </Reveal>
      <Reveal>
        <CapabilitiesSection />
      </Reveal>
      <Reveal>
        <HowItWorksSection />
      </Reveal>
      <Reveal>
        <WorkedExampleSection />
      </Reveal>
      <Reveal>
        <ArchitectureSection />
      </Reveal>
      <Reveal>
        <ProductPreviewSection />
      </Reveal>
      <Reveal>
        <EvaluationSection />
      </Reveal>
      <Reveal>
        <FaqSection />
      </Reveal>
      <Reveal>
        <SecuritySection />
      </Reveal>
      <Reveal>
        <ClosingCtaSection />
      </Reveal>
    </>
  );
}
