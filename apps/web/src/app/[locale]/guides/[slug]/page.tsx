import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { setRequestLocale } from 'next-intl/server';
import { ArrowLeft, ArrowRight, Clock } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { GUIDES, getGuideBySlug } from '@/content/guides';
import { routing } from '@/i18n/routing';
import { localeUrl } from '@/lib/site';

export function generateStaticParams() {
  return routing.locales.flatMap((locale) =>
    GUIDES.map((g) => ({ locale, slug: g.slug }))
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const guide = getGuideBySlug(slug);
  if (!guide) return {};

  const lang = locale === 'en' ? 'en' : 'id';
  const content = guide[lang];
  const path = `/guides/${guide.slug}`;
  const url = localeUrl(locale, path);

  return {
    title: `${content.title} — Rute Unik`,
    description: content.description,
    keywords: guide.keywords,
    alternates: {
      canonical: url,
      languages: {
        id: localeUrl('id', path),
        en: localeUrl('en', path),
        'x-default': localeUrl('id', path),
      },
    },
    openGraph: {
      title: content.title,
      description: content.description,
      url,
      type: 'article',
      publishedTime: guide.publishedAt,
      modifiedTime: guide.updatedAt,
    },
  };
}

export default async function GuideDetailPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  setRequestLocale(locale);

  const guide = getGuideBySlug(slug);
  if (!guide) {
    notFound();
  }

  const lang = locale === 'en' ? 'en' : 'id';
  const isId = lang === 'id';
  const content = guide[lang];
  const url = localeUrl(locale, `/guides/${guide.slug}`);

  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: content.title,
    description: content.description,
    datePublished: guide.publishedAt,
    dateModified: guide.updatedAt,
    inLanguage: locale,
    mainEntityOfPage: url,
    author: {
      '@type': 'Organization',
      name: 'Rute Unik',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Rute Unik',
    },
  };

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Rute Unik',
        item: localeUrl(locale, '/'),
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: isId ? 'Panduan' : 'Guides',
        item: localeUrl(locale, '/guides'),
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: content.title,
        item: url,
      },
    ],
  };

  return (
    <article className="max-w-3xl mx-auto py-6 space-y-8">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />

      <div>
        <Link
          href="/guides"
          className="inline-flex items-center gap-1.5 text-xs font-data font-semibold text-ink/70 hover:text-ink transition-colors"
        >
          <ArrowLeft size={13} />
          <span>{isId ? 'Semua Panduan' : 'All Guides'}</span>
        </Link>
      </div>

      <header className="space-y-3 border-b border-contour-tan pb-6">
        <div className="flex items-center gap-3 text-xs font-data text-ink/60">
          <span className="inline-flex items-center gap-1">
            <Clock size={12} />
            {content.readingTimeMinutes} {isId ? 'menit baca' : 'min read'}
          </span>
          <span>•</span>
          <time dateTime={guide.updatedAt}>{guide.updatedAt}</time>
        </div>

        <h1 className="font-display text-2xl sm:text-4xl font-black text-ink leading-tight">
          {content.title}
        </h1>

        <p className="font-body text-base text-ink/80 leading-relaxed">
          {content.intro}
        </p>
      </header>

      <div className="space-y-7">
        {content.sections.map((section) => (
          <section key={section.heading} className="space-y-3">
            <h2 className="font-display text-xl font-bold text-ink">
              {section.heading}
            </h2>
            {section.paragraphs.map((p, i) => (
              <p
                key={i}
                className="font-body text-sm sm:text-base text-ink/85 leading-relaxed"
              >
                {p}
              </p>
            ))}
            {section.bullets && section.bullets.length > 0 && (
              <ul className="list-disc pl-5 space-y-1.5 font-body text-sm sm:text-base text-ink/85">
                {section.bullets.map((b, i) => (
                  <li key={i}>{b}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      <div className="paper-card bg-chalk border border-contour-tan rounded-[8px] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="font-display text-base font-bold text-ink">
            {isId ? 'Siap mencoba di jalan?' : 'Ready to hit the streets?'}
          </p>
          <p className="font-body text-xs text-ink/70 mt-0.5">
            {isId
              ? 'Lihat rute GPS Art di kotamu atau bagikan file GPX milikmu.'
              : 'Browse GPS-art routes in your city or share your own GPX.'}
          </p>
        </div>
        <Link
          href={content.ctaHref}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-[6px] bg-trail-orange text-chalk font-display text-xs font-bold uppercase tracking-wider hover:opacity-90 transition-opacity shrink-0"
        >
          <span>{content.ctaLabel}</span>
          <ArrowRight size={13} />
        </Link>
      </div>
    </article>
  );
}
