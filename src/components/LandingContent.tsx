import { useState } from 'react';
import { ArrowDown, ArrowRight } from 'lucide-react';
import type { AppPage } from './PersistentStoreCanvas';
import { BeforeAfterSlider } from './BeforeAfterSlider';
import { PrivacyMediaFrame } from './PrivacyMediaFrame';
import { RetailIntelligenceVisual } from './RetailIntelligenceVisual';

interface LandingContentProps {
  onNavigate: (page: AppPage) => void;
}

interface WorkflowStage {
  num: string;
  title: string;
  description: string;
  accent: string;
}

const WORKFLOW_STAGES: readonly WorkflowStage[] = [
  {
    num: '01',
    title: 'Video Input',
    description: 'Live CCTV camera or recorded video.',
    accent: '#2563EB',
  },
  {
    num: '02',
    title: 'Video Processing',
    description: 'Video frames extracted for analysis.',
    accent: '#2563EB',
  },
  {
    num: '03',
    title: 'Privacy Intelligence',
    description: 'Customers, workers and sensitive regions detected.',
    accent: '#14B8A6',
  },
  {
    num: '04',
    title: 'Privacy Protection',
    description: 'Faces and other sensitive regions anonymized.',
    accent: '#14B8A6',
  },
  {
    num: '05',
    title: 'Privacy-Safe Output',
    description: 'Protected video generated.',
    accent: '#8B5CF6',
  },
  {
    num: '06',
    title: 'Retail Intelligence',
    description: 'Anonymous analytics and operational insights.',
    accent: '#8B5CF6',
  },
];

const INTELLIGENCE_CAPABILITIES: readonly { title: string; detail: string }[] = [
  {
    title: 'Customer counting',
    detail: 'Aggregated visitor volume across entrances and aisles without identity storage.',
  },
  {
    title: 'Worker classification',
    detail: 'Distinguishes store staff presence from shoppers for accurate operational metrics.',
  },
  {
    title: 'Store occupancy',
    detail: 'Real-time floor density visibility to support store comfort and safety planning.',
  },
  {
    title: 'Queue monitoring',
    detail: 'Checkout lane pressure observation to help balance register staffing.',
  },
  {
    title: 'Movement analysis',
    detail: 'High-level foot-traffic flow patterns across aisles and display zones.',
  },
  {
    title: 'Retail activity analytics',
    detail: 'Department engagement summaries derived strictly from anonymized visual scenes.',
  },
];

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

export function LandingContent({ onNavigate }: LandingContentProps) {
  const [activeStageIndex, setActiveStageIndex] = useState(2);

  return (
    <div className="relative z-10">
      <main>
        {/* HERO SECTION — Spacious framing so the persistent 3D retail store is the main attraction */}
        <section
          aria-labelledby="hero-heading"
          className="min-h-screen pt-24 pb-16 px-5 sm:px-8 flex flex-col justify-between max-w-6xl mx-auto"
        >
          <div className="flex-1 flex items-center py-8 lg:py-12">
            <div className="w-full max-w-[540px] editorial-panel rounded-2xl p-7 sm:p-10">
              <div className="mb-4 flex items-center gap-3">
                <img
                  src="/elara-logo.png"
                  alt="Elara"
                  className="h-6 w-auto object-contain select-none"
                />
                <span className="h-3.5 w-px bg-[#D1D5DB]" aria-hidden="true" />
                <p className="text-xs font-medium tracking-wide text-[#0D9488]">
                  AI-Powered Retail CCTV Privacy Protection
                </p>
              </div>

              <h1
                id="hero-heading"
                className="text-[clamp(2rem,3.1vw,2.95rem)] font-semibold leading-[1.1] tracking-[-0.03em] text-[#111827] mb-5"
              >
                Intelligence Without
                <br />
                Compromising Privacy.
              </h1>

              <p className="text-base sm:text-[17px] leading-[1.65] text-[#4B5563] mb-8 max-w-[54ch]">
                Transforming retail CCTV into privacy-preserving intelligence through
                intelligent visual analysis, sensitive-region anonymization and
                responsible retail analytics.
              </p>

              <div className="flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => scrollToSection('workflow-explanation')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                >
                  Explore Our Approach
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('project-overview')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-[#111827] bg-white border border-[#D1D5DB] rounded-lg hover:border-[#111827] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                >
                  Discover the Project
                </button>
              </div>
            </div>
          </div>

          {/* Quiet scroll indicator leaving center-right 3D store completely open */}
          <div className="flex items-center justify-between pt-4">
            <button
              type="button"
              onClick={() => scrollToSection('the-problem')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/88 border border-[#E5E7EB] text-xs font-medium text-[#4B5563] hover:text-[#111827] hover:border-[#D1D5DB] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB]"
            >
              <span>Scroll to explore the retail environment</span>
              <ArrowDown className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* SECTION 1 — THE PROBLEM */}
        <section
          id="the-problem"
          aria-labelledby="problem-heading"
          className="scroll-mt-20 py-24 sm:py-32 px-5 sm:px-8"
        >
          <div className="max-w-6xl mx-auto">
            <div className="editorial-panel rounded-2xl p-8 sm:p-12 lg:p-14">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                <div className="lg:col-span-5 space-y-5">
                  <p className="text-xs font-medium text-[#2563EB]">
                    01 · The Problem
                  </p>
                  <h2
                    id="problem-heading"
                    className="text-3xl sm:text-4xl font-semibold tracking-[-0.025em] leading-[1.14] text-[#111827]"
                  >
                    Every Camera Sees.
                    <br />
                    Every Person Deserves Privacy.
                  </h2>
                  <p className="text-base leading-[1.7] text-[#4B5563]">
                    Retail CCTV helps monitor store activity, but surveillance footage may
                    contain sensitive personal information.
                  </p>
                  <p className="text-base leading-[1.7] text-[#4B5563]">
                    Faces, license plates and other identifiable visual details should be
                    protected—ensuring that everyday shoppers and store employees are not
                    exposed when video feeds are reviewed or analyzed.
                  </p>
                </div>

                <div className="lg:col-span-7">
                  <PrivacyMediaFrame mode="raw" />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Breathing space revealing the continuous 3D supermarket */}
        <div className="h-16 sm:h-24" aria-hidden="true" />

        {/* SECTION 2 — OUR APPROACH */}
        <section
          id="our-approach"
          aria-labelledby="approach-heading"
          className="scroll-mt-20 py-20 sm:py-28 px-5 sm:px-8"
        >
          <div className="max-w-6xl mx-auto">
            <div className="editorial-panel rounded-2xl p-8 sm:p-12 lg:p-14">
              <div className="max-w-2xl mb-10 space-y-4">
                <p className="text-xs font-medium text-[#0D9488]">
                  02 · Our Approach
                </p>
                <h2
                  id="approach-heading"
                  className="text-3xl sm:text-4xl font-semibold tracking-[-0.025em] leading-[1.14] text-[#111827]"
                >
                  See the Store.
                  <br />
                  Protect the Individual.
                </h2>
                <p className="text-base sm:text-[17px] leading-[1.7] text-[#4B5563]">
                  Elara analyzes retail CCTV footage to identify
                  privacy-sensitive regions and anonymize them while preserving useful
                  operational information.
                </p>
              </div>

              <PrivacyMediaFrame mode="transition" />
            </div>
          </div>
        </section>

        <div className="h-16 sm:h-24" aria-hidden="true" />

        {/* SECTION 3 — HOW ELARA WORKS */}
        <section
          id="workflow-explanation"
          aria-labelledby="workflow-heading"
          className="scroll-mt-20 py-20 sm:py-28 px-5 sm:px-8"
        >
          <div className="max-w-6xl mx-auto">
            <div className="editorial-panel rounded-2xl p-8 sm:p-12 lg:p-14">
              <div className="max-w-2xl mb-12 space-y-4">
                <p className="text-xs font-medium text-[#2563EB]">
                  03 · How Elara Works
                </p>
                <h2
                  id="workflow-heading"
                  className="text-3xl sm:text-4xl font-semibold tracking-[-0.025em] leading-[1.14] text-[#111827]"
                >
                  Six Focused Stages from Camera Feed to Responsible Insight.
                </h2>
                <p className="text-base leading-[1.7] text-[#4B5563]">
                  Each stage separates visual privacy protection from retail analytics so
                  identifiable details are safeguarded before insights are produced.
                </p>
              </div>

              {/* Clean architectural horizontal/vertical stepped progression (concise explanation) */}
              <div className="relative">
                {/* Connecting desktop architectural line */}
                <div
                  className="hidden lg:block absolute top-6 left-6 right-6 h-px bg-[#E5E7EB]"
                  aria-hidden="true"
                />

                <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-6 lg:gap-5">
                  {WORKFLOW_STAGES.map((stage, idx) => {
                    const isFocused = activeStageIndex === idx;
                    return (
                      <li key={stage.num} className="relative">
                        <button
                          type="button"
                          onClick={() => setActiveStageIndex(idx)}
                          onMouseEnter={() => setActiveStageIndex(idx)}
                          className={`w-full text-left p-5 rounded-xl border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                            isFocused
                              ? 'bg-white border-[#2563EB]/40 shadow-sm'
                              : 'bg-[#FAFAF8]/90 border-[#E5E7EB] hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-4">
                            <span
                              className="font-[family-name:var(--font-mono)] text-xs font-medium tabular-nums"
                              style={{ color: stage.accent }}
                            >
                              {stage.num}.
                            </span>
                            <span
                              aria-hidden="true"
                              className="w-6 h-0.5 rounded-full transition-opacity"
                              style={{
                                backgroundColor: stage.accent,
                                opacity: isFocused ? 1 : 0.3,
                              }}
                            />
                          </div>
                          <h3 className="text-[15px] font-semibold text-[#111827] leading-snug mb-2">
                            {stage.title}
                          </h3>
                          <p className="text-xs leading-relaxed text-[#4B5563]">
                            {stage.description}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          </div>
        </section>

        <div className="h-16 sm:h-24" aria-hidden="true" />

        {/* SECTION 4 — PRIVACY IN ACTION */}
        <section
          id="privacy-in-action"
          aria-labelledby="action-heading"
          className="scroll-mt-20 py-20 sm:py-28 px-5 sm:px-8"
        >
          <div className="max-w-6xl mx-auto">
            <div className="editorial-panel rounded-2xl p-8 sm:p-12 lg:p-14">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end mb-10">
                <div className="lg:col-span-7 space-y-4">
                  <p className="text-xs font-medium text-[#0D9488]">
                    04 · Privacy in Action
                  </p>
                  <h2
                    id="action-heading"
                    className="text-3xl sm:text-4xl font-semibold tracking-[-0.025em] leading-[1.14] text-[#111827]"
                  >
                    Privacy by Design.
                    <br />
                    Intelligence by Purpose.
                  </h2>
                </div>
                <div className="lg:col-span-5">
                  <p className="text-base leading-[1.7] text-[#4B5563]">
                    Slide across the checkout scene to inspect how anonymization protects
                    both customers and store employees while keeping queues, baskets and
                    store operations clearly legible.
                  </p>
                </div>
              </div>

              <BeforeAfterSlider />
            </div>
          </div>
        </section>

        <div className="h-16 sm:h-24" aria-hidden="true" />

        {/* SECTION 5 — RETAIL INTELLIGENCE */}
        <section
          id="retail-intelligence"
          aria-labelledby="intelligence-heading"
          className="scroll-mt-20 py-20 sm:py-28 px-5 sm:px-8"
        >
          <div className="max-w-6xl mx-auto">
            <div className="editorial-panel rounded-2xl p-8 sm:p-12 lg:p-14">
              <div className="max-w-2xl mb-10 space-y-4">
                <p className="text-xs font-medium text-[#8B5CF6]">
                  05 · Retail Intelligence
                </p>
                <h2
                  id="intelligence-heading"
                  className="text-3xl sm:text-4xl font-semibold tracking-[-0.025em] leading-[1.14] text-[#111827]"
                >
                  Useful Insights.
                  <br />
                  Without Personal Identity.
                </h2>
                <p className="text-base sm:text-[17px] leading-[1.7] text-[#4B5563]">
                  Once sensitive visual details are anonymized, the system can support
                  practical operational visibility across the store floor without ever
                  identifying individuals.
                </p>
              </div>

              {/* Clean editorial 2-row capability directory (no dashboard card clutter) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6 pb-10 mb-10 border-b border-[#E5E7EB]">
                {INTELLIGENCE_CAPABILITIES.map((cap, index) => (
                  <div key={cap.title} className="space-y-1.5">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-[family-name:var(--font-mono)] text-xs text-[#6B7280] tabular-nums">
                        0{index + 1}
                      </span>
                      <h3 className="text-[15px] font-semibold text-[#111827]">
                        {cap.title}
                      </h3>
                    </div>
                    <p className="text-sm leading-relaxed text-[#4B5563] pl-7">
                      {cap.detail}
                    </p>
                  </div>
                ))}
              </div>

              <RetailIntelligenceVisual />
            </div>
          </div>
        </section>

        <div className="h-16 sm:h-24" aria-hidden="true" />

        {/* SECTION 6 — PROJECT OVERVIEW */}
        <section
          id="project-overview"
          aria-labelledby="overview-heading"
          className="scroll-mt-20 py-20 sm:py-28 px-5 sm:px-8"
        >
          <div className="max-w-6xl mx-auto">
            <div className="editorial-panel rounded-2xl p-8 sm:p-12 lg:p-16">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
                <div className="lg:col-span-7 space-y-5">
                  <p className="text-xs font-medium text-[#2563EB]">
                    06 · Project Overview
                  </p>
                  <h2
                    id="overview-heading"
                    className="text-3xl sm:text-4xl font-semibold tracking-[-0.025em] leading-[1.14] text-[#111827]"
                  >
                    Building a More Responsible Vision for Retail Surveillance.
                  </h2>
                  <p className="text-base sm:text-[17px] leading-[1.7] text-[#4B5563]">
                    The goal of Elara is to deliver an AI-powered CCTV
                    privacy intelligence system that combines computer vision, privacy
                    protection and retail analytics into a unified, accountable pipeline.
                  </p>
                  <p className="text-base leading-[1.7] text-[#4B5563]">
                    By integrating sensitive-region detection directly ahead of retail
                    analytics, the project demonstrates how store operators can understand
                    occupancy, queues and floor activity while respecting the anonymity of
                    every shopper and staff member.
                  </p>

                  <div className="pt-3">
                    <button
                      type="button"
                      onClick={() => onNavigate('project')}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#2563EB] rounded-lg hover:bg-[#1D4ED8] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
                    >
                      Explore Project
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Clean editorial project summary column (zero fabricated metrics) */}
                <div className="lg:col-span-5 lg:border-l lg:border-[#E5E7EB] lg:pl-10 space-y-6">
                  <div>
                    <h3 className="text-xs font-medium text-[#6B7280] mb-1.5">
                      Core Focus
                    </h3>
                    <p className="text-sm font-medium text-[#111827] leading-relaxed">
                      Computer vision detection paired with real-time sensitive-region
                      anonymization for retail CCTV environments.
                    </p>
                  </div>

                  <div className="h-px bg-[#E5E7EB]" aria-hidden="true" />

                  <div>
                    <h3 className="text-xs font-medium text-[#6B7280] mb-1.5">
                      Privacy Principle
                    </h3>
                    <p className="text-sm font-medium text-[#111827] leading-relaxed">
                      Protects both customers and store employees without facial
                      recognition or personal identity profiling.
                    </p>
                  </div>

                  <div className="h-px bg-[#E5E7EB]" aria-hidden="true" />

                  <div>
                    <h3 className="text-xs font-medium text-[#6B7280] mb-1.5">
                      Analytical Scope
                    </h3>
                    <p className="text-sm font-medium text-[#111827] leading-relaxed">
                      Anonymous occupancy, customer counting, worker classification, queue
                      monitoring and movement analysis.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FINAL CLOSING SECTION */}
        <section
          aria-labelledby="closing-heading"
          className="py-24 sm:py-32 px-5 sm:px-8"
        >
          <div className="max-w-4xl mx-auto">
            <div className="editorial-panel rounded-2xl px-8 py-14 sm:px-14 sm:py-20 text-center">
              <div className="flex justify-center mb-4">
                <img
                  src="/elara-logo.png"
                  alt="Elara"
                  className="h-7 w-auto object-contain select-none"
                />
              </div>
              <h2
                id="closing-heading"
                className="text-3xl sm:text-5xl font-semibold tracking-[-0.03em] leading-[1.1] text-[#111827] mb-5"
              >
                Smarter Surveillance.
                <br />
                Stronger Privacy.
              </h2>
              <p className="text-base sm:text-lg leading-[1.65] text-[#4B5563] max-w-xl mx-auto mb-9">
                Elara makes retail video analytics more useful,
                responsible and privacy-preserving.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('workflow')}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-medium text-white bg-[#111827] rounded-lg hover:bg-[#2563EB] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
              >
                Explore Our Workflow
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* MINIMAL PROFESSIONAL FOOTER */}
      <footer className="bg-[#FAFAF8]/95 border-t border-[#E5E7EB]">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <img
              src="/elara-logo.png"
              alt="Elara"
              className="h-6 w-auto object-contain select-none"
            />
            <p className="text-sm text-[#4B5563] mt-1.5">
              AI-Powered Retail CCTV Privacy Protection
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex items-center gap-4 text-sm text-[#4B5563]"
          >
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="hover:text-[#111827] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded-sm"
            >
              Home
            </button>
            <span aria-hidden="true" className="text-[#D1D5DB]">
              |
            </span>
            <button
              type="button"
              onClick={() => onNavigate('workflow')}
              className="hover:text-[#111827] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded-sm"
            >
              Workflow
            </button>
            <span aria-hidden="true" className="text-[#D1D5DB]">
              |
            </span>
            <button
              type="button"
              onClick={() => onNavigate('project')}
              className="hover:text-[#111827] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded-sm"
            >
              Project
            </button>
          </nav>
        </div>
      </footer>
    </div>
  );
}
