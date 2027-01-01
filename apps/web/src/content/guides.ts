export interface GuideSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface GuideLocalizedContent {
  title: string;
  description: string;
  readingTimeMinutes: number;
  intro: string;
  sections: GuideSection[];
  ctaLabel: string;
  ctaHref: '/' | '/upload';
}

export interface GuideArticle {
  slug: string;
  publishedAt: string;
  updatedAt: string;
  keywords: string[];
  id: GuideLocalizedContent;
  en: GuideLocalizedContent;
}

export const GUIDES: GuideArticle[] = [
  {
    slug: 'apa-itu-strava-art-gps-art',
    publishedAt: '2026-12-01',
    updatedAt: '2027-01-01',
    keywords: [
      'strava art',
      'gps art',
      'rute lari unik',
      'strava art indonesia',
      'cara bikin strava art',
    ],
    id: {
      title: 'Apa Itu Strava Art (GPS Art) & Cara Memulainya untuk Pelari',
      description:
        'Panduan lengkap mengenal Strava Art / GPS Art: cara kerja, memilih rute berbentuk hewan atau simbol di kotamu, dan tips lari pertamamu.',
      readingTimeMinutes: 4,
      intro:
        'Strava Art—atau lebih umum disebut GPS Art—adalah seni menggambar bentuk hewan, benda, kata, atau simbol di atas peta jalanan menggunakan jejak GPS saat berlari atau bersepeda.',
      sections: [
        {
          heading: 'Bagaimana Cara Kerja GPS Art?',
          paragraphs: [
            'Setiap kali kamu menyalakan aplikasi pelacak lari (seperti Rute Unik atau Strava), ponsel mencatat titik koordinat GPS setiap detik. Jika rute jalan yang kamu lalui membentuk pola tertentu—misalnya telinga, ekor, dan kaki—hasil rekamanmu di peta akan tampak seperti ilustrasi.',
            'Tantangan terbesarnya bukan sekadar lari jauh, tetapi menemukan kombinasi gang, jalan raya, dan taman yang secara alami membentuk gambar yang rapi.',
          ],
        },
        {
          heading: 'Cara Mudah Memulai Tanpa Menggambar dari Nol',
          paragraphs: [
            'Kamu tidak perlu menghabiskan berjam-jam menatap peta sebelum lari. Di Rute Unik, komunitas pelari sudah menyiapkan file GPX yang teruji di berbagai kota seperti Yogyakarta, Bandung, dan Jakarta.',
          ],
          bullets: [
            'Buka direktori Rute Unik dan aktifkan mode Peta untuk melihat rute terdekat dari posisimu.',
            'Periksa titik Start (hijau) dan arah awal rute pada halaman detail.',
            'Unduh GPX atau langsung jalankan Mode Lari di aplikasi Android Rute Unik untuk dipandu suara turn-by-turn.',
          ],
        },
        {
          heading: 'Tips Memilih Rute Pertama',
          paragraphs: [
            'Mulailah dengan jarak 4–7 km agar kamu tetap fokus pada belokan tanpa kelelahan. Rute di area kampus atau kompleks perumahan berpola grid biasanya paling mudah diikuti dan minim jalan buntu.',
          ],
        },
      ],
      ctaLabel: 'Jelajahi Rute GPS Art Sekarang',
      ctaHref: '/',
    },
    en: {
      title: 'What Is Strava Art (GPS Art) and How to Run Your First Shape',
      description:
        'A practical beginner guide to Strava Art / GPS Art: how GPS drawing works, picking a curated route near you, and tips for clean linework.',
      readingTimeMinutes: 4,
      intro:
        'Strava Art—also known as GPS Art—is the practice of turning your running or cycling GPS trace into recognizable shapes, animals, symbols, or typography on a street map.',
      sections: [
        {
          heading: 'How Does GPS Art Work?',
          paragraphs: [
            'While you run, your phone or watch records a continuous stream of GPS coordinates. By choosing a deliberate sequence of streets, alleys, and park paths, the resulting polyline forms an illustration when viewed from above.',
            'The hardest part is usually route planning: finding real, runnable roads that trace a recognizable silhouette without dead ends or unsafe crossings.',
          ],
        },
        {
          heading: 'Start Faster with Community-Tested GPX Routes',
          paragraphs: [
            'Instead of spending hours sketching on a map from scratch, you can browse tested GPS-art routes in cities like Yogyakarta, Bandung, and Jakarta.',
          ],
          bullets: [
            'Switch the directory to Map View to spot routes near your neighborhood.',
            'Check the green Start marker and initial direction arrow on the route detail map.',
            'Download the GPX file or launch Run Mode in the Rute Unik Android app for voice turn-by-turn guidance.',
          ],
        },
        {
          heading: 'Picking Your First Route',
          paragraphs: [
            'Aim for a 4–7 km route for your first GPS-art run. University campuses and gridded residential neighborhoods usually give the cleanest turns and safest sidewalks.',
          ],
        },
      ],
      ctaLabel: 'Browse GPS Art Routes',
      ctaHref: '/',
    },
  },
  {
    slug: 'tips-sinyal-gps-rapi-saat-lari',
    publishedAt: '2026-12-10',
    updatedAt: '2027-01-01',
    keywords: [
      'tips gps lari akurat',
      'strava art rapi',
      'gps melenceng saat lari',
      'pause strava art',
    ],
    id: {
      title: '5 Tips Menjaga Garis GPS Tetap Rapi Saat Lari GPS Art',
      description:
        'Hindari garis lurus memotong gambar atau belokan melenceng saat membuat Strava Art dengan 5 kebiasaan praktis ini.',
      readingTimeMinutes: 3,
      intro:
        'Satu kesalahan kecil saat jeda (pause) atau salah belok di persimpangan bisa membuat bentuk kucing atau bintang di peta terlihat terpotong. Berikut cara menghindarinya.',
      sections: [
        {
          heading: '1. Jangan Berpindah Tempat Saat Mode Pause',
          paragraphs: [
            'Jika kamu menekan Pause lalu berjalan menjauh dan menekan Resume, banyak aplikasi akan menarik garis lurus dari titik lama ke titik baru. Selalu lanjutkan lari dari titik yang sama—atau gunakan aplikasi yang memisahkan segmen saat jeda.',
          ],
        },
        {
          heading: '2. Gunakan Panduan Suara agar Fokus ke Jalan',
          paragraphs: [
            'Terus menatap layar HP di persimpangan rawan membuatmu terlewat belokan atau kurang waspada terhadap kendaraan. Aktifkan panduan suara turn-by-turn dan pasang earphone satu sisi.',
          ],
        },
        {
          heading: '3. Tunggu Sinyal GPS Stabil Sebelum Start',
          paragraphs: [
            'Beri waktu 10–15 detik di ruang terbuka sebelum mulai berlari agar akurasi GPS turun ke bawah 10 meter. Ini mencegah garis acak di titik awal gambar.',
          ],
          bullets: [
            'Aktifkan mode Lokasi Akurasi Tinggi di pengaturan ponsel.',
            'Matikan penghemat baterai agresif untuk aplikasi pelacak lari.',
            'Jika harus memutar atau detour karena jalan ditutup, kembali ke titik jalur terdekat agar bentuk utama tetap utuh.',
          ],
        },
      ],
      ctaLabel: 'Lihat Koleksi Rute Teruji',
      ctaHref: '/',
    },
    en: {
      title: '5 Tips to Keep Your GPS Art Linework Clean and Sharp',
      description:
        'Avoid accidental straight-line shortcuts, GPS drift, and missed turns on your next GPS-art run with these five habits.',
      readingTimeMinutes: 3,
      intro:
        'A single missed turn or moving too far while paused can slice right through the middle of your GPS artwork. Here is how to keep your lines crisp.',
      sections: [
        {
          heading: '1. Never Move Far While Paused',
          paragraphs: [
            'If you pause at one corner, walk 200 meters, and hit resume, many trackers connect the two points with a straight line across buildings. Resume from the same spot—or use a tracker that splits paused segments cleanly.',
          ],
        },
        {
          heading: '2. Rely on Turn-by-Turn Audio Cues',
          paragraphs: [
            'Staring at your phone at every intersection slows you down and is unsafe in traffic. Audio prompts let you keep your eyes on the road while hitting every turn.',
          ],
        },
        {
          heading: '3. Let GPS Lock Before You Start Running',
          paragraphs: [
            'Wait 10–15 seconds in an open spot until accuracy settles below 10 meters so the start of your shape does not spike.',
          ],
          bullets: [
            'Keep High Accuracy location enabled on Android.',
            'Disable aggressive battery optimization for your running tracker.',
            'If a street is blocked, detour cleanly and rejoin the nearest point on the shape.',
          ],
        },
      ],
      ctaLabel: 'Explore Curated Routes',
      ctaHref: '/',
    },
  },
  {
    slug: 'cara-buat-dan-upload-rute-gpx',
    publishedAt: '2026-12-20',
    updatedAt: '2027-01-01',
    keywords: [
      'upload gpx strava art',
      'cara export gpx strava',
      'bagikan rute lari unik',
      'rute unik upload',
    ],
    id: {
      title: 'Cara Export File GPX & Upload Rute GPS Art Kamu ke Rute Unik',
      description:
        'Sudah berhasil menggambar bentuk unik saat lari? Pelajari cara export GPX dari Strava atau Garmin lalu membagikannya ke komunitas Rute Unik.',
      readingTimeMinutes: 3,
      intro:
        'Setiap karya GPS Art yang kamu lari bisa menjadi inspirasi bagi pelari lain di kotamu. Begini cara mengunggah file GPX ke direktori Rute Unik.',
      sections: [
        {
          heading: 'Langkah 1: Siapkan File .GPX',
          paragraphs: [
            'Jika kamu merekam lari menggunakan Strava (versi web), buka halaman aktivitasmu, klik ikon titik tiga (•••), lalu pilih "Export GPX". Pengguna Garmin Connect atau Coros juga dapat mengekspor aktivitas langsung ke format GPX.',
          ],
        },
        {
          heading: 'Langkah 2: Upload & Deteksi Duplikat Otomatis',
          paragraphs: [
            'Buka halaman Upload di Rute Unik, pilih file .gpx milikmu, isi nama rute serta kota. Sistem kami otomatis menghitung jarak, elevasi, membuat pratinjau siluet SVG, dan mengecek kemiripan bentuk agar direktori tetap terkurasi.',
          ],
          bullets: [
            'Gunakan nama yang menggambarkan bentuk dan lokasi (contoh: "Kucing UGM" atau "Bintang Monas").',
            'Pastikan rute benar-benar dapat dilalui dengan aman oleh pelari lain.',
          ],
        },
      ],
      ctaLabel: 'Upload Rute GPX Sekarang',
      ctaHref: '/upload',
    },
    en: {
      title: 'How to Export a GPX File and Share Your GPS Art on Rute Unik',
      description:
        'Finished running a creative GPS-art shape? Learn how to export your GPX from Strava or your GPS watch and publish it to the Rute Unik directory.',
      readingTimeMinutes: 3,
      intro:
        'Once you have run a recognizable GPS-art shape, sharing the GPX lets other runners in your city follow the exact same streets.',
      sections: [
        {
          heading: 'Step 1: Export Your .GPX Track',
          paragraphs: [
            'From Strava on the web, open your activity, click the three-dot menu (•••), and choose "Export GPX". Garmin Connect, Coros, and Suunto also support one-click GPX export.',
          ],
        },
        {
          heading: 'Step 2: Upload to Rute Unik',
          paragraphs: [
            'Head to the Upload page, drop in your .gpx file, and add the route name and city. Rute Unik automatically computes distance, elevation gain, the SVG silhouette, and checks for duplicate shapes.',
          ],
          bullets: [
            'Pick a descriptive name combining the shape and neighborhood (for example, "Kucing UGM").',
            'Make sure the streets are safe and accessible for fellow runners.',
          ],
        },
      ],
      ctaLabel: 'Upload a GPX Route',
      ctaHref: '/upload',
    },
  },
];

export function getGuideBySlug(slug: string): GuideArticle | undefined {
  return GUIDES.find((g) => g.slug === slug);
}
