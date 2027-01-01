import React from 'react';
import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { BookOpen, Clock, ArrowRight } from 'lucide-react';
import { Link } from '@/i18n/routing';
import { GUIDES } from '@/content/guides';
import { localeUrl } from '@/lib/site';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const isId = locale === 'id';
  const title = isId
    ? 'Panduan & Artikel Strava Art / GPS Art — Rute Unik'
    : 'Strava Art & GPS Art Guides — Rute Unik';
  const description = isId
    ? 'Pelajari cara membuat Strava Art, tips menjaga sinyal GPS tetap rapi saat lari, dan cara export/upload rute GPX ke Rute Unik.'
    : 'Learn how Strava Art / GPS Art works, tips for clean GPS linework while running, and how to export and share GPX routes.';

  const url = localeUrl(locale, '/guides');
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: {
        id: localeUrl('id', '/guides'),
        en: localeUrl('en', '/guides'),
        'x-default': localeUrl('id', '/guides'),
      },
    },
    openGraph: {
      title,
      description,
      url,
      type: 'website',
    },
  };
}

export default async function GuidesIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const lang = locale === 'en' ? 'en' : 'id';
  const isId = lang === 'id';

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: isId ? 'Panduan GPS Art — Rute Unik' : 'GPS Art Guides — Rute Unik',
    url: localeUrl(locale, '/guides'),
    inLanguage: locale,
    hasPart: GUIDES.map((g) => ({
      '@type': 'Article',
      headline: g[lang].title,
      url: localeUrl(locale, `/guides/${g.slug}`),
      datePublished: g.publishedAt,
      dateModified: g.updatedAt,
    })),
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 py-6">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header className="space-y-3 border-b border-contour-tan pb-6">
        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-[4px] bg-chalk border border-contour-tan text-xs font-data font-semibold text-ink/80">
          <BookOpen size={13} />
          <span>{isId ? 'PANDUAN & ARTIKEL' : 'GUIDES & ARTICLES'}</span>
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-black text-ink tracking-tight">
          {isId
            ? 'Panduan Lari Strava Art & GPS Art'
            : 'Strava Art & GPS Art Running Guides'}
        </h1>
        <p className="font-body text-sm sm:text-base text-ink/75 max-w-2xl">
          {isId
            ? 'Pelajari cara memulai lari berbentuk gambar di peta, menjaga garis GPS tetap rapi, dan membagikan rute GPX milikmu ke komunitas.'
            : 'Learn how to run recognizable shapes on city streets, keep your GPS trace crisp, and share your own GPX routes with the community.'}
        </p>
      </header>

      <div className="grid grid-cols-1 gap-5">
        {GUIDES.map((guide) => {
          const content = guide[lang];
          return (
            <article
              key={guide.slug}
              className="paper-card bg-chalk border border-contour-tan rounded-[8px] p-6 hover:border-ink transition-colors"
            >
              <div className="flex flex-wrap items-center gap-3 text-xs font-data text-ink/60 mb-2">
                <span className="inline-flex items-center gap-1">
                  <Clock size={12} />
                  {content.readingTimeMinutes}{' '}
                  {isId ? 'menit baca' : 'min read'}
                </span>
                <span>•</span>
                <time dateTime={guide.updatedAt}>{guide.updatedAt}</time>
              </div>

              <h2 className="font-display text-xl font-bold text-ink mb-2">
                <Link
                  href={`/guides/${guide.slug}`}
                  className="hover:text-trail-orange transition-colors"
                >
                  {content.title}
                </Link>
              </h2>

              <p className="font-body text-sm text-ink/75 mb-4 leading-relaxed">
                {content.description}
              </p>

              <Link
                href={`/guides/${guide.slug}`}
                className="inline-flex items-center gap-1.5 text-xs font-display font-bold uppercase tracking-wider text-trail-orange hover:underline"
              >
                <span>{isId ? 'Baca Panduan' : 'Read Guide'}</span>
                <ArrowRight size={13} />
              </Link>
            </article>
          );
        })}
      </div>
    </div>
  );
}
