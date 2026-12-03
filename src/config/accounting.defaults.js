/**
 * Definisi strategi jurnal Multi-Entry (Double, Triple, Fourple).
 * Data Bagan Akun (COA) dikelola 100% langsung di basis data Supabase
 * (lihat src/supabase/seeds/coa_standard.sql untuk seed awal).
 */
export const ENTRY_MODE_DEFINITIONS = {
  double: {
    id: 'double',
    label: 'Double-Entry (2 Kaki Standar)',
    legsCount: 2,
    description: 'Mencatat Debit dan Kredit pada dimensi akrual secara seimbang.',
  },
  triple: {
    id: 'triple',
    label: 'Triple-Entry (3 Kaki + Jejak Kriptografi)',
    legsCount: 3,
    description: 'Menambahkan kaki ke-3 berisi segel bukti SHA-256 pada dimensi audit.',
  },
  fourple: {
    id: 'fourple',
    label: 'Fourple-Entry (4 Kaki Akrual + Anggaran)',
    legsCount: 4,
    description: 'Memposting 2 kaki akrual sekaligus 2 kaki realisasi anggaran secara simultan.',
  },
};
