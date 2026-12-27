-- =============================================================================
-- 0001_rls_audit — Row Level Security sesuai matriks RBAC (design.md) dan
-- Log_Audit append-only (Req 30.2). KHUSUS Supabase: memakai auth.uid(), skema
-- `auth` dan `storage`.
--
-- Model akses:
--   * Server Next.js memakai DATABASE_URL (peran `postgres`, pemilik tabel) sehingga
--     melewati RLS. Otorisasi utama tetap `lib/authz` (guard) di server.
--   * RLS adalah jaring pengaman kedua untuk akses via Supabase API (supabase-js dari
--     peramban, Realtime) dengan peran `anon` / `authenticated`.
--   * Tabel tanpa kebijakan untuk suatu operasi = ditolak (default deny RLS).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Tautan akun aplikasi ke Supabase Auth
-- ---------------------------------------------------------------------------
ALTER TABLE public.app_user
  ADD CONSTRAINT app_user_auth_fk FOREIGN KEY (id) REFERENCES auth.users (id) ON DELETE CASCADE;

-- Buat baris app_user otomatis saat akun Auth dibuat (oleh Admin_Sistem / seed).
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.app_user (id, email) VALUES (NEW.id, lower(NEW.email))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- ---------------------------------------------------------------------------
-- 2. Fungsi bantu RLS (SECURITY DEFINER agar tidak rekursif terhadap RLS
--    peran_assignment). Logika "Peran aktif" sama dengan lib/authz/session.ts:
--    mulai <= hari ini AND (selesai IS NULL OR selesai > hari ini).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_roles()
RETURNS public.peran[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(DISTINCT pa.role), '{}')
  FROM public.peran_assignment pa
  JOIN public.app_user u ON u.id = pa.user_id AND u.status = 'aktif'
  WHERE pa.user_id = auth.uid()
    AND pa.mulai <= current_date
    AND (pa.selesai IS NULL OR pa.selesai > current_date);
$$;

CREATE OR REPLACE FUNCTION public.has_any_role(roles public.peran[])
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.current_roles() && roles;
$$;

CREATE OR REPLACE FUNCTION public.current_anggota_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.id FROM public.anggota a WHERE a.user_id = auth.uid() LIMIT 1;
$$;

-- Kepala_Bidang yang aktif untuk bidang tertentu (scope "-bidang", Req 2.6).
CREATE OR REPLACE FUNCTION public.is_kabid_of(target_bidang uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT target_bidang IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.peran_assignment pa
    WHERE pa.user_id = auth.uid() AND pa.role = 'Kepala_Bidang' AND pa.bidang_id = target_bidang
      AND pa.mulai <= current_date AND (pa.selesai IS NULL OR pa.selesai > current_date)
  );
$$;

-- Staf_Huminfo atau Kepala_Bidang Huminfo (scope "-huminfo").
CREATE OR REPLACE FUNCTION public.is_huminfo()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_any_role('{Staf_Huminfo}') OR EXISTS (
    SELECT 1 FROM public.peran_assignment pa JOIN public.bidang b ON b.id = pa.bidang_id
    WHERE pa.user_id = auth.uid() AND pa.role = 'Kepala_Bidang' AND b.kode = 'huminfo'
      AND pa.mulai <= current_date AND (pa.selesai IS NULL OR pa.selesai > current_date)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_pengurus()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_any_role('{Ketua_DR,Pemangku_Adat,Sekretaris,Bendahara,Kepala_Bidang,Staf_Huminfo,Admin_Sistem}');
$$;

-- Boleh melihat data induk / turunan Anggota: diri sendiri, BPH + Pembina, Kepala_Bidang bidangnya.
CREATE OR REPLACE FUNCTION public.can_view_anggota(target_anggota uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT target_anggota = public.current_anggota_id()
      OR public.has_any_role('{Ketua_DR,Pemangku_Adat,Sekretaris,Bendahara,Pembina}')
      OR EXISTS (SELECT 1 FROM public.anggota a WHERE a.id = target_anggota AND public.is_kabid_of(a.bidang_id));
$$;

-- Ketua_Reka_Kerja / Ketua_DR / Kepala_Bidang pemilik kegiatan (scope "-kegiatan").
CREATE OR REPLACE FUNCTION public.can_manage_kegiatan(target_kegiatan uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_any_role('{Ketua_DR}') OR EXISTS (
    SELECT 1 FROM public.kegiatan k
    WHERE k.id = target_kegiatan
      AND (public.is_kabid_of(k.bidang_id)
           OR (k.ketua_reka_id = public.current_anggota_id() AND public.has_any_role('{Ketua_Reka_Kerja}')))
  );
$$;

-- Kelola Rapat: Ketua_DR, Pemangku_Adat, Sekretaris, atau Kepala_Bidang untuk rapat bidangnya.
CREATE OR REPLACE FUNCTION public.can_manage_rapat(target_rapat uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_any_role('{Ketua_DR,Pemangku_Adat,Sekretaris}') OR EXISTS (
    SELECT 1 FROM public.rapat r WHERE r.id = target_rapat AND public.is_kabid_of(r.bidang_id)
  );
$$;

-- Sesi presensi: pengelola Rapat + Ketua_Reka_Kerja untuk rapat kegiatannya.
CREATE OR REPLACE FUNCTION public.can_run_presensi(target_rapat uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.can_manage_rapat(target_rapat) OR EXISTS (
    SELECT 1 FROM public.rapat r JOIN public.kegiatan k ON k.id = r.kegiatan_id
    WHERE r.id = target_rapat AND k.ketua_reka_id = public.current_anggota_id()
      AND public.has_any_role('{Ketua_Reka_Kerja}')
  );
$$;

CREATE OR REPLACE FUNCTION public.can_view_request(target_request uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_huminfo() OR public.has_any_role('{Ketua_DR}') OR EXISTS (
    SELECT 1 FROM public.request_desain r WHERE r.id = target_request AND r.pemohon_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.is_participant(target_percakapan uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.peserta_percakapan p WHERE p.percakapan_id = target_percakapan AND p.user_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Aktifkan RLS pada SELURUH tabel public (default deny)
-- ---------------------------------------------------------------------------
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '__drizzle_migrations' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Kebijakan per tabel
-- ---------------------------------------------------------------------------

-- Akun, Peran, Periode, Bidang, Pengaturan (kelola: Admin_Sistem)
CREATE POLICY app_user_select ON public.app_user FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_any_role('{Admin_Sistem}'));
CREATE POLICY app_user_admin_write ON public.app_user FOR ALL TO authenticated
  USING (public.has_any_role('{Admin_Sistem}')) WITH CHECK (public.has_any_role('{Admin_Sistem}'));

CREATE POLICY peran_assignment_select ON public.peran_assignment FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_any_role('{Admin_Sistem}'));
CREATE POLICY peran_assignment_admin_write ON public.peran_assignment FOR ALL TO authenticated
  USING (public.has_any_role('{Admin_Sistem}')) WITH CHECK (public.has_any_role('{Admin_Sistem}'));

CREATE POLICY periode_select ON public.periode FOR SELECT TO authenticated USING (true);
CREATE POLICY periode_admin_write ON public.periode FOR ALL TO authenticated
  USING (public.has_any_role('{Admin_Sistem}')) WITH CHECK (public.has_any_role('{Admin_Sistem}'));

CREATE POLICY bidang_select ON public.bidang FOR SELECT TO authenticated USING (true);
CREATE POLICY bidang_admin_write ON public.bidang FOR ALL TO authenticated
  USING (public.has_any_role('{Admin_Sistem}')) WITH CHECK (public.has_any_role('{Admin_Sistem}'));

CREATE POLICY pengaturan_select ON public.pengaturan_sistem FOR SELECT TO authenticated USING (true);
CREATE POLICY pengaturan_admin_write ON public.pengaturan_sistem FOR ALL TO authenticated
  USING (public.has_any_role('{Admin_Sistem}')) WITH CHECK (public.has_any_role('{Admin_Sistem}'));

CREATE POLICY bobot_select ON public.bobot_keaktifan FOR SELECT TO authenticated USING (true);
CREATE POLICY bobot_admin_write ON public.bobot_keaktifan FOR ALL TO authenticated
  USING (public.has_any_role('{Admin_Sistem}')) WITH CHECK (public.has_any_role('{Admin_Sistem}'));

-- Buku induk Anggota: Anggota hanya data diri; tulis penuh Sekretaris.
CREATE POLICY anggota_select ON public.anggota FOR SELECT TO authenticated
  USING (public.can_view_anggota(id));
CREATE POLICY anggota_sekretaris_write ON public.anggota FOR ALL TO authenticated
  USING (public.has_any_role('{Sekretaris}')) WITH CHECK (public.has_any_role('{Sekretaris}'));
-- Pembatasan kolom untuk "self" ditegakkan di service (RLS tidak membatasi kolom).
CREATE POLICY anggota_self_update ON public.anggota FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE POLICY riwayat_jenjang_select ON public.riwayat_jenjang FOR SELECT TO authenticated
  USING (public.can_view_anggota(anggota_id));
CREATE POLICY riwayat_jenjang_insert ON public.riwayat_jenjang FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role('{Sekretaris}'));

CREATE POLICY progres_select ON public.progres_sku_skk FOR SELECT TO authenticated
  USING (public.can_view_anggota(anggota_id));
CREATE POLICY progres_write ON public.progres_sku_skk FOR ALL TO authenticated
  USING (public.has_any_role('{Sekretaris}')) WITH CHECK (public.has_any_role('{Sekretaris}'));

-- Skor & penanda tidak aktif: hanya dihitung server (cron), dibaca sesuai can_view_anggota.
CREATE POLICY skor_select ON public.skor_keaktifan FOR SELECT TO authenticated
  USING (public.can_view_anggota(anggota_id));
CREATE POLICY penanda_select ON public.penanda_tidak_aktif FOR SELECT TO authenticated
  USING (public.can_view_anggota(anggota_id));

CREATE POLICY sp_select ON public.surat_peringatan FOR SELECT TO authenticated
  USING (public.can_view_anggota(anggota_id));
CREATE POLICY sp_insert ON public.surat_peringatan FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role('{Pemangku_Adat}') AND oleh_id = auth.uid());

CREATE POLICY tindak_lanjut_select ON public.tindak_lanjut_pembinaan FOR SELECT TO authenticated
  USING (public.has_any_role('{Pembina,Ketua_DR,Pemangku_Adat}'));
CREATE POLICY tindak_lanjut_insert ON public.tindak_lanjut_pembinaan FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role('{Pembina,Ketua_DR}') AND oleh_id = auth.uid());

CREATE POLICY persetujuan_select ON public.persetujuan_pembina FOR SELECT TO authenticated
  USING (public.has_any_role('{Pembina,Ketua_DR,Pemangku_Adat,Sekretaris}'));
CREATE POLICY persetujuan_insert ON public.persetujuan_pembina FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role('{Ketua_DR,Pemangku_Adat,Sekretaris}') AND diajukan_oleh = auth.uid());
CREATE POLICY persetujuan_decide ON public.persetujuan_pembina FOR UPDATE TO authenticated
  USING (public.has_any_role('{Pembina}')) WITH CHECK (public.has_any_role('{Pembina}'));

-- Rapat & Presensi
CREATE POLICY rapat_select ON public.rapat FOR SELECT TO authenticated USING (true);
CREATE POLICY rapat_insert ON public.rapat FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role('{Ketua_DR,Pemangku_Adat,Sekretaris}') OR public.is_kabid_of(bidang_id));
CREATE POLICY rapat_update ON public.rapat FOR UPDATE TO authenticated
  USING (public.can_manage_rapat(id)) WITH CHECK (public.can_manage_rapat(id));
CREATE POLICY rapat_delete ON public.rapat FOR DELETE TO authenticated USING (public.can_manage_rapat(id));

CREATE POLICY peserta_wajib_select ON public.peserta_wajib FOR SELECT TO authenticated
  USING (anggota_id = public.current_anggota_id() OR public.can_run_presensi(rapat_id));
CREATE POLICY peserta_wajib_write ON public.peserta_wajib FOR ALL TO authenticated
  USING (public.can_manage_rapat(rapat_id)) WITH CHECK (public.can_manage_rapat(rapat_id));

CREATE POLICY kode_presensi_all ON public.kode_presensi FOR ALL TO authenticated
  USING (public.can_run_presensi(rapat_id)) WITH CHECK (public.can_run_presensi(rapat_id));

-- Presensi diri dicatat server setelah validasi Kode_Presensi; klien tidak boleh insert langsung.
CREATE POLICY presensi_select ON public.presensi FOR SELECT TO authenticated
  USING (anggota_id = public.current_anggota_id() OR public.can_run_presensi(rapat_id)
         OR public.has_any_role('{Ketua_DR,Pemangku_Adat,Sekretaris,Pembina}'));
CREATE POLICY presensi_koreksi ON public.presensi FOR ALL TO authenticated
  USING (public.can_run_presensi(rapat_id)) WITH CHECK (public.can_run_presensi(rapat_id));

CREATE POLICY izin_select ON public.izin FOR SELECT TO authenticated
  USING (anggota_id = public.current_anggota_id() OR public.can_run_presensi(rapat_id));
CREATE POLICY izin_insert_self ON public.izin FOR INSERT TO authenticated
  WITH CHECK (anggota_id = public.current_anggota_id() AND status = 'Menunggu');
CREATE POLICY izin_decide ON public.izin FOR UPDATE TO authenticated
  USING (public.can_run_presensi(rapat_id)) WITH CHECK (public.can_run_presensi(rapat_id));

CREATE POLICY risalah_select ON public.risalah_rapat FOR SELECT TO authenticated
  USING (diterbitkan OR public.can_manage_rapat(rapat_id));
CREATE POLICY risalah_write ON public.risalah_rapat FOR ALL TO authenticated
  USING (public.can_manage_rapat(rapat_id)) WITH CHECK (public.can_manage_rapat(rapat_id));
CREATE POLICY risalah_versi_select ON public.risalah_versi FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.risalah_rapat r WHERE r.id = risalah_id AND public.can_manage_rapat(r.rapat_id)));
CREATE POLICY risalah_versi_insert ON public.risalah_versi FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.risalah_rapat r WHERE r.id = risalah_id AND public.can_manage_rapat(r.rapat_id)));

-- Program kerja & Kegiatan: baca semua akun; tulis Ketua_DR / Kepala_Bidang (bidang) / Ketua_Reka (kegiatan).
CREATE POLICY proker_select ON public.program_kerja FOR SELECT TO authenticated USING (true);
CREATE POLICY proker_write ON public.program_kerja FOR ALL TO authenticated
  USING (public.has_any_role('{Ketua_DR}') OR public.is_kabid_of(bidang_id))
  WITH CHECK (public.has_any_role('{Ketua_DR}') OR public.is_kabid_of(bidang_id));

CREATE POLICY kegiatan_select ON public.kegiatan FOR SELECT TO authenticated USING (true);
CREATE POLICY kegiatan_insert ON public.kegiatan FOR INSERT TO authenticated
  WITH CHECK (public.has_any_role('{Ketua_DR}') OR public.is_kabid_of(bidang_id));
CREATE POLICY kegiatan_update ON public.kegiatan FOR UPDATE TO authenticated
  USING (public.can_manage_kegiatan(id)) WITH CHECK (public.can_manage_kegiatan(id));

CREATE POLICY reka_kerja_select ON public.reka_kerja FOR SELECT TO authenticated USING (true);
CREATE POLICY reka_kerja_write ON public.reka_kerja FOR ALL TO authenticated
  USING (public.can_manage_kegiatan(kegiatan_id)) WITH CHECK (public.can_manage_kegiatan(kegiatan_id));
CREATE POLICY reka_anggota_select ON public.reka_anggota FOR SELECT TO authenticated USING (true);
CREATE POLICY reka_anggota_write ON public.reka_anggota FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.reka_kerja r WHERE r.id = reka_kerja_id AND public.can_manage_kegiatan(r.kegiatan_id)))
  WITH CHECK (EXISTS (SELECT 1 FROM public.reka_kerja r WHERE r.id = reka_kerja_id AND public.can_manage_kegiatan(r.kegiatan_id)));
CREATE POLICY laporan_select ON public.laporan_perkembangan FOR SELECT TO authenticated USING (true);
CREATE POLICY laporan_write ON public.laporan_perkembangan FOR ALL TO authenticated
  USING (public.can_manage_kegiatan(kegiatan_id)) WITH CHECK (public.can_manage_kegiatan(kegiatan_id));
CREATE POLICY delegasi_select ON public.delegasi FOR SELECT TO authenticated USING (true);
CREATE POLICY delegasi_write ON public.delegasi FOR ALL TO authenticated
  USING (public.has_any_role('{Ketua_DR,Sekretaris}')) WITH CHECK (public.has_any_role('{Ketua_DR,Sekretaris}'));

CREATE POLICY tugas_select ON public.tugas FOR SELECT TO authenticated
  USING (penerima_id = public.current_anggota_id() OR pemberi_id = auth.uid()
         OR public.has_any_role('{Ketua_DR,Sekretaris}') OR public.is_kabid_of(bidang_id)
         OR (kegiatan_id IS NOT NULL AND public.can_manage_kegiatan(kegiatan_id)));
CREATE POLICY tugas_insert ON public.tugas FOR INSERT TO authenticated
  WITH CHECK (pemberi_id = auth.uid() AND (public.has_any_role('{Ketua_DR,Sekretaris}') OR public.is_kabid_of(bidang_id)
         OR (kegiatan_id IS NOT NULL AND public.can_manage_kegiatan(kegiatan_id))));
-- Penerima menandai selesai; kolom yang boleh diubah dibatasi service.
CREATE POLICY tugas_update ON public.tugas FOR UPDATE TO authenticated
  USING (penerima_id = public.current_anggota_id() OR pemberi_id = auth.uid()
         OR public.has_any_role('{Ketua_DR,Sekretaris}') OR public.is_kabid_of(bidang_id))
  WITH CHECK (penerima_id = public.current_anggota_id() OR pemberi_id = auth.uid()
         OR public.has_any_role('{Ketua_DR,Sekretaris}') OR public.is_kabid_of(bidang_id));

-- Keuangan: baca Pembina/Ketua_DR/Bendahara; tulis Bendahara. Transparansi Anggota lewat server (identitas disamarkan, Req 20.4).
CREATE POLICY buku_kas_select ON public.buku_kas FOR SELECT TO authenticated
  USING (public.has_any_role('{Pembina,Ketua_DR,Bendahara}'));
CREATE POLICY buku_kas_write ON public.buku_kas FOR ALL TO authenticated
  USING (public.has_any_role('{Bendahara}')) WITH CHECK (public.has_any_role('{Bendahara}'));
CREATE POLICY transaksi_select ON public.transaksi FOR SELECT TO authenticated
  USING (public.has_any_role('{Pembina,Ketua_DR,Bendahara}'));
CREATE POLICY transaksi_write ON public.transaksi FOR ALL TO authenticated
  USING (public.has_any_role('{Bendahara}')) WITH CHECK (public.has_any_role('{Bendahara}'));
CREATE POLICY anggaran_select ON public.anggaran FOR SELECT TO authenticated
  USING (public.has_any_role('{Pembina,Ketua_DR,Bendahara}') OR public.is_kabid_of(bidang_id));
CREATE POLICY anggaran_write ON public.anggaran FOR ALL TO authenticated
  USING (public.has_any_role('{Bendahara}')) WITH CHECK (public.has_any_role('{Bendahara}'));

CREATE POLICY pengajuan_dana_select ON public.pengajuan_dana FOR SELECT TO authenticated
  USING (diajukan_oleh = auth.uid() OR public.has_any_role('{Pembina,Ketua_DR,Bendahara}'));
CREATE POLICY pengajuan_dana_insert ON public.pengajuan_dana FOR INSERT TO authenticated
  WITH CHECK (diajukan_oleh = auth.uid() AND status = 'Diajukan'
              AND (public.is_kabid_of(bidang_id) OR (kegiatan_id IS NOT NULL AND public.can_manage_kegiatan(kegiatan_id))));
CREATE POLICY pengajuan_dana_approve ON public.pengajuan_dana FOR UPDATE TO authenticated
  USING (public.has_any_role('{Ketua_DR,Bendahara}')) WITH CHECK (public.has_any_role('{Ketua_DR,Bendahara}'));

CREATE POLICY iuran_select ON public.iuran FOR SELECT TO authenticated
  USING (anggota_id = public.current_anggota_id() OR public.has_any_role('{Pembina,Ketua_DR,Bendahara}'));
CREATE POLICY iuran_bendahara_write ON public.iuran FOR ALL TO authenticated
  USING (public.has_any_role('{Bendahara}')) WITH CHECK (public.has_any_role('{Bendahara}'));
-- Anggota mengunggah bukti bayar (status -> Menunggu Verifikasi), tidak boleh menandai Lunas sendiri.
CREATE POLICY iuran_self_bukti ON public.iuran FOR UPDATE TO authenticated
  USING (anggota_id = public.current_anggota_id())
  WITH CHECK (anggota_id = public.current_anggota_id() AND status = 'Menunggu Verifikasi');

-- Request Desain & Konten Publik (Huminfo)
CREATE POLICY request_select ON public.request_desain FOR SELECT TO authenticated
  USING (public.can_view_request(id));
CREATE POLICY request_insert ON public.request_desain FOR INSERT TO authenticated
  WITH CHECK (pemohon_id = auth.uid() AND status = 'Diajukan' AND public.has_any_role('{Kepala_Bidang,Ketua_Reka_Kerja}'));
CREATE POLICY request_update ON public.request_desain FOR UPDATE TO authenticated
  USING (public.is_huminfo() OR pemohon_id = auth.uid()) WITH CHECK (public.is_huminfo() OR pemohon_id = auth.uid());
CREATE POLICY versi_desain_select ON public.versi_desain FOR SELECT TO authenticated
  USING (public.can_view_request(request_id));
CREATE POLICY versi_desain_insert ON public.versi_desain FOR INSERT TO authenticated
  WITH CHECK (public.is_huminfo());
CREATE POLICY riwayat_request_select ON public.riwayat_request FOR SELECT TO authenticated
  USING (public.can_view_request(request_id));
CREATE POLICY riwayat_request_insert ON public.riwayat_request FOR INSERT TO authenticated
  WITH CHECK (public.can_view_request(request_id) AND pelaku_id = auth.uid());

CREATE POLICY konten_public_read ON public.konten_publik FOR SELECT TO anon, authenticated
  USING (terbit OR public.is_huminfo());
CREATE POLICY konten_huminfo_write ON public.konten_publik FOR ALL TO authenticated
  USING (public.is_huminfo()) WITH CHECK (public.is_huminfo());

-- Pesan: hanya peserta percakapan (Req 16.6)
CREATE POLICY percakapan_select ON public.percakapan FOR SELECT TO authenticated
  USING (public.is_participant(id));
CREATE POLICY percakapan_insert ON public.percakapan FOR INSERT TO authenticated
  WITH CHECK (dibuat_oleh = auth.uid());
CREATE POLICY peserta_select ON public.peserta_percakapan FOR SELECT TO authenticated
  USING (public.is_participant(percakapan_id));
CREATE POLICY peserta_insert ON public.peserta_percakapan FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.percakapan p WHERE p.id = percakapan_id AND p.dibuat_oleh = auth.uid()));
CREATE POLICY peserta_update_self ON public.peserta_percakapan FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY pesan_select ON public.pesan FOR SELECT TO authenticated
  USING (public.is_participant(percakapan_id));
CREATE POLICY pesan_insert ON public.pesan FOR INSERT TO authenticated
  WITH CHECK (pengirim_id = auth.uid() AND public.is_participant(percakapan_id));
CREATE POLICY pesan_update ON public.pesan FOR UPDATE TO authenticated
  USING (public.is_participant(percakapan_id)) WITH CHECK (public.is_participant(percakapan_id));

-- Notifikasi: milik sendiri. Outbox: tanpa kebijakan (server saja).
CREATE POLICY notifikasi_select_own ON public.notifikasi FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY notifikasi_update_own ON public.notifikasi FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY preferensi_own ON public.preferensi_notifikasi FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Dokumen: sesuai tingkat akses (Req 26.3)
CREATE POLICY dokumen_select ON public.dokumen FOR SELECT TO anon, authenticated
  USING (
    tingkat_akses = 'Publik'
    OR (tingkat_akses = 'Anggota' AND auth.uid() IS NOT NULL AND cardinality(public.current_roles()) > 0)
    OR (tingkat_akses = 'Pengurus' AND (public.is_pengurus() OR public.has_any_role('{Pembina}')))
    OR (tingkat_akses = 'BPH_Pembina' AND public.has_any_role('{Ketua_DR,Pemangku_Adat,Sekretaris,Bendahara,Pembina}'))
  );
CREATE POLICY dokumen_write ON public.dokumen FOR ALL TO authenticated
  USING (public.has_any_role('{Sekretaris,Ketua_DR}') OR public.is_kabid_of(bidang_id))
  WITH CHECK (public.has_any_role('{Sekretaris,Ketua_DR}') OR public.is_kabid_of(bidang_id));

-- Inventaris
CREATE POLICY barang_select ON public.barang_inventaris FOR SELECT TO authenticated USING (true);
CREATE POLICY barang_write ON public.barang_inventaris FOR ALL TO authenticated
  USING (public.has_any_role('{Sekretaris}')) WITH CHECK (public.has_any_role('{Sekretaris}'));
CREATE POLICY peminjaman_select ON public.peminjaman FOR SELECT TO authenticated
  USING (peminjam_id = public.current_anggota_id() OR public.has_any_role('{Sekretaris,Ketua_DR}'));
CREATE POLICY peminjaman_insert_self ON public.peminjaman FOR INSERT TO authenticated
  WITH CHECK (peminjam_id = public.current_anggota_id() AND status = 'Diajukan');
CREATE POLICY peminjaman_sekretaris_update ON public.peminjaman FOR UPDATE TO authenticated
  USING (public.has_any_role('{Sekretaris}')) WITH CHECK (public.has_any_role('{Sekretaris}'));

-- Log_Audit: baca Pembina, Ketua_DR, Pemangku_Adat, Admin_Sistem (Req 30.3). Tulis hanya server.
CREATE POLICY audit_select ON public.audit_log FOR SELECT TO authenticated
  USING (public.has_any_role('{Pembina,Ketua_DR,Pemangku_Adat,Admin_Sistem}'));

-- ---------------------------------------------------------------------------
-- 5. Log_Audit append-only (Req 30.2): tolak UPDATE, DELETE, TRUNCATE oleh SIAPA PUN,
--    termasuk peran pemilik/service role.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.audit_log_tolak_perubahan()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Log_Audit bersifat append-only: % tidak diizinkan', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END $$;

CREATE TRIGGER audit_log_no_update_delete
  BEFORE UPDATE OR DELETE ON public.audit_log
  FOR EACH ROW EXECUTE FUNCTION public.audit_log_tolak_perubahan();
CREATE TRIGGER audit_log_no_truncate
  BEFORE TRUNCATE ON public.audit_log
  FOR EACH STATEMENT EXECUTE FUNCTION public.audit_log_tolak_perubahan();

REVOKE UPDATE, DELETE, TRUNCATE ON public.audit_log FROM anon, authenticated;

-- ---------------------------------------------------------------------------
-- 6. Bucket Storage privat (unduhan hanya via URL bertanda tangan dari server)
-- ---------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('bukti', 'bukti', false), ('dokumen', 'dokumen', false), ('desain', 'desain', false), ('publik', 'publik', true)
ON CONFLICT (id) DO NOTHING;
