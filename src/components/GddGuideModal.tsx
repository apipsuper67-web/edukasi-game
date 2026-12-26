import React, { useState } from 'react';
import { X } from 'lucide-react';

interface GddGuideModalProps {
  onClose: () => void;
}

type GuideTab = 'gdd' | 'assets' | 'tech';

export function GddGuideModal({ onClose }: GddGuideModalProps) {
  const [tab, setTab] = useState<GuideTab>('gdd');

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gdd-modal-title"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#fbf8f1] text-slate-900 border-2 border-[#18273e] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-[#f2eadb]">
          <div>
            <h2 id="gdd-modal-title" className="font-display text-2xl font-extrabold text-[#18273e]">
              Dokumentasi Proyek: EDUVERSE
            </h2>
            <p className="text-sm text-slate-600">
              Game Design Document (GDD), Daftar Aset, dan Panduan Teknis Siap Pakai
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan GDD"
            className="p-2 rounded-lg text-slate-700 hover:bg-slate-200/80 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Clean Segmented Tabs */}
        <div className="px-6 pt-4 pb-3 border-b border-slate-200 bg-white flex flex-wrap gap-2" role="tablist">
          {[
            { id: 'gdd' as const, label: '1. Game Design Document' },
            { id: 'assets' as const, label: '2. Daftar Aset Game' },
            { id: 'tech' as const, label: '3. Arsitektur & Pengembangan' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 rounded-lg text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                tab === item.id
                  ? 'bg-[#18273e] text-amber-100'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-5 text-sm leading-relaxed text-slate-800">
          {tab === 'gdd' && (
            <>
              <section>
                <h3 className="font-display text-lg font-bold text-[#18273e] mb-2">
                  Konsep Inti &amp; Alur Permainan
                </h3>
                <p>
                  <strong>EDUVERSE: The School Adventure</strong> adalah game petualangan edukasi co-op top-down 2D
                  berbasis Web (HTML5 Canvas + React + TypeScript) untuk 2–4 pemain dalam satu perangkat (didukung rekan
                  Bot Co-op otomatis agar tetap seru dimainkan berdua atau sendiri saat demo kelas).
                </p>
                <ol className="list-decimal pl-5 mt-2.5 space-y-1.5">
                  <li>
                    <strong>Layar Menu &amp; Persiapan Tim:</strong> Pemain memilih jenjang soal (SD, SMP, atau SMA/SMK),
                    mengisi nama kelompok, dan menentukan 2–4 karakter dengan spesialisasi bidang masing-masing.
                  </li>
                  <li>
                    <strong>Eksplorasi &amp; Kerja Sama:</strong> Pemain bergerak serentak di peta top-down, mengumpulkan
                    kristal bonus, menghindari rintangan berpola, menginjak <em>Pelat Tekan Sinergi</em> secara bersamaan
                    untuk membuka pedestal terkunci, lalu menyelesaikan tantangan edukasi untuk mengumpulkan 3 Kunci.
                  </li>
                  <li>
                    <strong>Pembukaan Gerbang &amp; Progres:</strong> Setelah 3 Kunci terkumpul, Gerbang Portal terbuka.
                    Menyelesaikan keempat dunia mencatat rekor tim ke Papan Skor (Leaderboard).
                  </li>
                </ol>
              </section>

              <section>
                <h3 className="font-display text-lg font-bold text-[#18273e] mb-2">
                  Kontrol Multiplayer Lokal (1 Perangkat)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-white border border-slate-200">
                    <div className="font-bold text-slate-900">Pemain 1 (Arka · Matematika)</div>
                    <div className="text-slate-600 mt-0.5">Gerak: W A S D atau Klik Peta · Interaksi: E</div>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-slate-200">
                    <div className="font-bold text-slate-900">Pemain 2 (Nadia · IPA)</div>
                    <div className="text-slate-600 mt-0.5">Gerak: Tombol Panah · Interaksi: Enter (atau Mode Bot)</div>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-slate-200">
                    <div className="font-bold text-slate-900">Pemain 3 (Bima · Sejarah)</div>
                    <div className="text-slate-600 mt-0.5">Gerak: I J K L · Interaksi: U (atau Mode Bot)</div>
                  </div>
                  <div className="p-3 rounded-xl bg-white border border-slate-200">
                    <div className="font-bold text-slate-900">Pemain 4 (Sari · Ekologi)</div>
                    <div className="text-slate-600 mt-0.5">Gerak: T F G H · Interaksi: Y (atau Mode Bot)</div>
                  </div>
                </div>
              </section>

              <section>
                <h3 className="font-display text-lg font-bold text-[#18273e] mb-2">
                  Mekanik Kerja Sama 4 Dunia
                </h3>
                <ul className="space-y-2 list-disc pl-5">
                  <li>
                    <strong>Level 1 — Math World:</strong> 2 pemain menginjak Pelat Sinergi biru secara bersamaan untuk
                    membuka Pedestal Logika tengah, sambil memecahkan 3 kuis berhitung &amp; geometri.
                  </li>
                  <li>
                    <strong>Level 2 — Science Lab:</strong> Mengaktifkan Sakelar Kutub (+) dan (-) untuk menyalakan
                    Reaktor Eksperimen, sambil menghindari Uap Panas berpola dan menyelesaikan eksperimen IPA.
                  </li>
                  <li>
                    <strong>Level 3 — History Land:</strong> Menjelajahi pelataran Candi Nusantara, menekan Pelat Batu
                    Candi berdua untuk membuka Naskah Nusantara, dan menjawab kuis sejarah Indonesia.
                  </li>
                  <li>
                    <strong>Level 4 — Eco World:</strong> Aksi nyata memilah 3 jenis sampah (Organik, Daur Ulang, B3) ke
                    tong yang sesuai untuk memperoleh Kunci pertama, ditambah 2 Totem Ekologi.
                  </li>
                </ul>
              </section>
            </>
          )}

          {tab === 'assets' && (
            <div className="space-y-4">
              <p>
                Seluruh aset dasar di bawah ini sudah terpasang dan aktif di dalam aplikasi sehingga game langsung bisa
                dimainkan maupun dimodifikasi untuk pengembangan tugas sekolah:
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse bg-white rounded-xl overflow-hidden border border-slate-200">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 text-xs">
                      <th className="py-2.5 px-4 font-bold">Kategori</th>
                      <th className="py-2.5 px-4 font-bold">Aset Terpasang</th>
                      <th className="py-2.5 px-4 font-bold">Fungsi &amp; Cara Kustomisasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    <tr>
                      <td className="py-2.5 px-4 font-semibold">Key Art &amp; Potret</td>
                      <td className="py-2.5 px-4">Ilustrasi Pulau Eduverse (16:9) &amp; 4 Potret Karakter (1:1)</td>
                      <td className="py-2.5 px-4">Tersimpan di <code className="font-mono text-xs">src/assets/images/</code> dan didaftarkan di <code className="font-mono text-xs">src/game/assets.ts</code></td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-4 font-semibold">Sprite &amp; Tilemap 2D</td>
                      <td className="py-2.5 px-4">4 Tema Peta (Math, Science, History, Eco), 4 Sprite Karakter, Pelat Tekan, Gerbang, Sampah &amp; Tong</td>
                      <td className="py-2.5 px-4">Dirender 60 FPS di <code className="font-mono text-xs">src/game/renderer.ts</code> dan peta ASCII di <code className="font-mono text-xs">src/game/levels.ts</code></td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-4 font-semibold">UI &amp; Ikon SVG</td>
                      <td className="py-2.5 px-4">Logo Crest EDUVERSE, Hati Nyawa 3-Status, Kunci Emas, Tombol HUD</td>
                      <td className="py-2.5 px-4">Vektor tajam bebas pecah di <code className="font-mono text-xs">src/components/EduverseIcons.tsx</code></td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-4 font-semibold">Audio SFX</td>
                      <td className="py-2.5 px-4">Efek suara ambil item, klik pelat, jawaban benar/salah, gerbang terbuka, &amp; fanfare menang</td>
                      <td className="py-2.5 px-4">Sintesis Web Audio API tanpa file MP3 eksternal di <code className="font-mono text-xs">src/game/audio.ts</code></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'tech' && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-[#18273e]">
                Struktur Kode Modular (Siap Dikembangkan)
              </h3>
              <p>
                Game dibangun menggunakan <strong>HTML5 Canvas2D + React + TypeScript</strong> agar ringan di komputer
                sekolah maupun proyektor kelas, tanpa perlu instalasi engine berat.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono bg-slate-900 text-slate-100 p-4 rounded-xl">
                <div>
                  <div className="text-amber-300 font-bold mb-1">Core Game Engine (src/game/)</div>
                  <ul className="space-y-1 text-slate-300">
                    <li>• types.ts — Definisi tipe state &amp; entitas</li>
                    <li>• assets.ts — Profil 4 hero &amp; kontrol keyboard</li>
                    <li>• questions.ts — Bank soal SD / SMP / SMA-SMK</li>
                    <li>• levels.ts — Desain peta ASCII 4 dunia</li>
                    <li>• rules.ts — Fisika kolisi, pelat co-op, skor, AI bot</li>
                    <li>• renderer.ts — Renderer Canvas2D + partikel</li>
                    <li>• audio.ts — Efek suara prosedural Web Audio</li>
                    <li>• storage.ts — Penyimpanan Leaderboard lokal</li>
                  </ul>
                </div>
                <div>
                  <div className="text-sky-300 font-bold mb-1">Antarmuka &amp; Navigasi (src/components/)</div>
                  <ul className="space-y-1 text-slate-300">
                    <li>• TitleScreen.tsx — Layar Menu Utama</li>
                    <li>• TeamSetupModal.tsx — Pilih Karakter &amp; Jenjang</li>
                    <li>• GameCanvas.tsx — Loop 60 FPS &amp; input keyboard</li>
                    <li>• GameHud.tsx — HUD skor, nyawa, kunci, timer</li>
                    <li>• QuizModal.tsx — Dialog soal, petunjuk &amp; pembahasan</li>
                    <li>• StatusModals.tsx — Jeda, Kemenangan &amp; Papan Skor</li>
                  </ul>
                </div>
              </div>
              <p className="text-slate-700">
                <strong>Tips Pengembangan Cepat:</strong> Untuk menambah soal pelajaran baru dari guru, cukup tambahkan
                objek baru ke array <code className="font-mono text-xs bg-slate-200 px-1.5 py-0.5 rounded">QUESTION_BANK</code>{' '}
                di <code className="font-mono text-xs bg-slate-200 px-1.5 py-0.5 rounded">src/game/questions.ts</code>.
                Untuk mengubah tata letak dinding dan jalur level, ubah peta simbol <code className="font-mono text-xs bg-slate-200 px-1.5 py-0.5 rounded">#</code>,{' '}
                <code className="font-mono text-xs bg-slate-200 px-1.5 py-0.5 rounded">.</code>, dan{' '}
                <code className="font-mono text-xs bg-slate-200 px-1.5 py-0.5 rounded">=</code> di{' '}
                <code className="font-mono text-xs bg-slate-200 px-1.5 py-0.5 rounded">src/game/levels.ts</code>.
              </p>
            </div>
          )}
        </div>

        <div className="px-6 py-3.5 bg-[#f2eadb] border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-[#18273e] hover:bg-[#233859] text-amber-50 font-bold text-sm cursor-pointer"
          >
            Tutup Panduan
          </button>
        </div>
      </div>
    </div>
  );
}
