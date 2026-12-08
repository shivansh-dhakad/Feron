import { ArchitectureSection } from "../components/landing/ArchitectureSection";
import { CapabilitiesSection } from "../components/landing/CapabilitiesSection";
import { EvaluationSection } from "../components/landing/EvaluationSection";
import { HeroSection } from "../components/landing/HeroSection";
import { HowItWorksSection } from "../components/landing/HowItWorksSection";
import { ProblemSolutionSection } from "../components/landing/ProblemSolutionSection";
import { ProductPreviewSection } from "../components/landing/ProductPreviewSection";
import { SecuritySection } from "../components/landing/SecuritySection";

export function LandingPage() {
  return (
    <>
      <HeroSection />
      <ProblemSolutionSection />
      <CapabilitiesSection />
      <HowItWorksSection />
      <ArchitectureSection />
      <ProductPreviewSection />
      <EvaluationSection />
      <SecuritySection />
    </>
  );
}
