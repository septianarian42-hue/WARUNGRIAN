import { useEffect, useState } from 'react';
import { LogOut, MapPin, Plus, Trash2 } from 'lucide-react';
import type { AddressDTO, UserProfile } from '../shared/types.ts';

interface ProfileViewProps {
  user: UserProfile;
  addresses: AddressDTO[];
  onSaveProfile: (payload: { name: string; phone: string }) => Promise<void>;
  onCreateAddress: (payload: Omit<AddressDTO, 'id'>) => Promise<void>;
  onDeleteAddress: (id: number) => Promise<void>;
  onSignOut: () => void;
}

export function ProfileView({
  user,
  addresses,
  onSaveProfile,
  onCreateAddress,
  onDeleteAddress,
  onSignOut,
}: ProfileViewProps) {
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Rumah');
  const [recipientName, setRecipientName] = useState(user.name);
  const [addrPhone, setAddrPhone] = useState(user.phone);
  const [fullAddress, setFullAddress] = useState('');
  const [addrNotes, setAddrNotes] = useState('');
  const [isDefault, setIsDefault] = useState(addresses.length === 0);
  const [addrErr, setAddrErr] = useState('');
  const [savingAddr, setSavingAddr] = useState(false);

  useEffect(() => {
    setName(user.name);
    setPhone(user.phone);
  }, [user.name, user.phone]);

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setSavingProfile(true);
    try {
      await onSaveProfile({ name: name.trim(), phone: phone.trim() });
      setProfileMsg('Profil berhasil disimpan.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Gagal menyimpan profil.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddrErr('');
    setSavingAddr(true);
    try {
      await onCreateAddress({
        label: addrLabel.trim() || 'Rumah',
        recipientName: recipientName.trim(),
        phone: addrPhone.trim(),
        fullAddress: fullAddress.trim(),
        notes: addrNotes.trim(),
        isDefault,
      });
      setShowAddrForm(false);
      setFullAddress('');
      setAddrNotes('');
    } catch (err) {
      setAddrErr(err instanceof Error ? err.message : 'Gagal menyimpan alamat.');
    } finally {
      setSavingAddr(false);
    }
  };

  return (
    <section className="mx-auto max-w-[960px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E1E7E3] pb-5">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#17211C]">Profil & Alamat</h1>
          <p className="mt-1 text-sm text-[#5A6861]">
            {user.email} <span aria-hidden="true">·</span>{' '}
            {user.role === 'admin' ? 'Penjaga Warung / Admin' : 'Pelanggan'}
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#D4DCD7] bg-white px-4 text-sm font-medium text-[#37463F] hover:bg-red-50 hover:text-red-700 hover:border-red-200 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Keluar
        </button>
      </div>

      <div className="mt-8 grid gap-8 md:grid-cols-12">
        <form
          onSubmit={handleProfileSubmit}
          className="rounded-xl border border-[#E1E7E3] bg-white p-6 md:col-span-5 h-fit"
        >
          <h2 className="text-base font-semibold text-[#17211C]">Data Kontak</h2>
          <p className="mt-1 text-xs text-[#5A6861]">
            Digunakan untuk konfirmasi pesanan saat pengambilan atau pengantaran.
          </p>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-semibold text-[#17211C]">
                Nama Lengkap
              </label>
              <input
                id="profile-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="profile-phone" className="block text-xs font-semibold text-[#17211C]">
                Nomor Telepon / WhatsApp
              </label>
              <input
                id="profile-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Contoh: 081234567890"
                className="mt-1.5 h-10 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
              />
            </div>
          </div>

          {profileErr && (
            <p className="mt-3 text-xs font-medium text-red-700" role="alert">
              {profileErr}
            </p>
          )}
          {profileMsg && (
            <p className="mt-3 text-xs font-medium text-emerald-800">{profileMsg}</p>
          )}

          <button
            type="submit"
            disabled={savingProfile}
            className="mt-5 flex h-10 w-full items-center justify-center rounded-lg bg-[#184E3B] text-sm font-semibold text-white hover:bg-[#133E2F] disabled:opacity-60 cursor-pointer"
          >
            {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
          </button>
        </form>

        <div className="rounded-xl border border-[#E1E7E3] bg-white p-6 md:col-span-7">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#17211C]">Alamat Pengantaran</h2>
              <p className="mt-1 text-xs text-[#5A6861]">
                Simpan alamat agar checkout layanan antar lebih cepat.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddrForm((v) => !v)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#184E3B] px-3 text-xs font-semibold text-[#184E3B] hover:bg-[#EFF6F3] shrink-0 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah
            </button>
          </div>

          {showAddrForm && (
            <form
              onSubmit={handleAddressSubmit}
              className="mt-5 space-y-3 border-y border-[#E6ECE8] py-5"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="addr-label" className="block text-xs font-medium text-[#37463F]">
                    Label Alamat
                  </label>
                  <input
                    id="addr-label"
                    type="text"
                    required
                    value={addrLabel}
                    onChange={(e) => setAddrLabel(e.target.value)}
                    placeholder="Rumah / Kontrakan"
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="addr-recipient" className="block text-xs font-medium text-[#37463F]">
                    Nama Penerima
                  </label>
                  <input
                    id="addr-recipient"
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="addr-phone" className="block text-xs font-medium text-[#37463F]">
                  Nomor Telepon
                </label>
                <input
                  id="addr-phone"
                  type="tel"
                  required
                  value={addrPhone}
                  onChange={(e) => setAddrPhone(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="addr-full" className="block text-xs font-medium text-[#37463F]">
                  Alamat Lengkap
                </label>
                <textarea
                  id="addr-full"
                  required
                  rows={2}
                  value={fullAddress}
                  onChange={(e) => setFullAddress(e.target.value)}
                  placeholder="Nama jalan, nomor rumah, RT/RW"
                  className="mt-1 w-full rounded-lg border border-[#D4DCD7] p-2.5 text-sm"
                />
              </div>
              <div>
                <label htmlFor="addr-notes" className="block text-xs font-medium text-[#37463F]">
                  Patokan (Opsional)
                </label>
                <input
                  id="addr-notes"
                  type="text"
                  value={addrNotes}
                  onChange={(e) => setAddrNotes(e.target.value)}
                  placeholder="Contoh: Pagar hijau sebelah musala"
                  className="mt-1 h-9 w-full rounded-lg border border-[#D4DCD7] px-3 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#37463F]">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                />
                Jadikan alamat utama
              </label>
              {addrErr && (
                <p className="text-xs font-medium text-red-700" role="alert">
                  {addrErr}
                </p>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  disabled={savingAddr}
                  className="h-9 rounded-lg bg-[#184E3B] px-4 text-xs font-semibold text-white hover:bg-[#133E2F] disabled:opacity-60 cursor-pointer"
                >
                  {savingAddr ? 'Menyimpan...' : 'Simpan Alamat'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddrForm(false)}
                  className="h-9 rounded-lg border border-[#D4DCD7] px-4 text-xs font-medium text-[#4A5952] cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </form>
          )}

          {addresses.length === 0 ? (
            <div className="mt-6 flex flex-col items-center py-8 text-center text-sm text-[#5A6861]">
              <MapPin className="h-5 w-5 text-[#7A8780]" />
              <p className="mt-2">Belum ada alamat tersimpan.</p>
            </div>
          ) : (
            <ul className="mt-5 divide-y divide-[#EDF1EE]">
              {addresses.map((addr) => (
                <li key={addr.id} className="flex items-start justify-between gap-4 py-4 first:pt-1">
                  <div>
                    <p className="text-sm font-semibold text-[#17211C]">
                      {addr.label}
                      {addr.isDefault && (
                        <span className="ml-2 text-xs font-medium text-[#184E3B]">
                          · Utama
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-xs text-[#4A5952]">
                      {addr.recipientName} <span aria-hidden="true">·</span> {addr.phone}
                    </p>
                    <p className="mt-1 text-sm text-[#37463F]">{addr.fullAddress}</p>
                    {addr.notes && <p className="mt-0.5 text-xs text-[#5A6861]">{addr.notes}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteAddress(addr.id)}
                    aria-label={`Hapus alamat ${addr.label}`}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#6B7A73] hover:bg-red-50 hover:text-red-700 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
