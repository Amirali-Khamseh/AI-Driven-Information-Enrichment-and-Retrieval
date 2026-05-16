"use client";

import { Header } from "@/components/header";
import { Hero } from "@/components/hero";
import { AboutSection } from "@/components/about-section";
import { UniversitiesSection } from "@/components/universities-section";
import { VisionSection } from "@/components/vision-section";
import { NewsSection } from "@/components/news-section";
import { ECampusSection } from "@/components/ecampus-section";
import { EventsSection } from "@/components/events-section";
import { Footer } from "@/components/footer";
import { useVisitorTracking } from "@/hooks/use-visitor-tracking";

export default function Home() {
  useVisitorTracking();

  return (
    <main id="main-content" tabIndex={-1} className="min-h-screen">
      <Header />
      <Hero />
      <AboutSection />
      <UniversitiesSection />
      <VisionSection />
      <NewsSection />
      <ECampusSection />
      <EventsSection />
      <Footer />
    </main>
  );
}
