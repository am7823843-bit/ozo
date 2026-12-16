import React, { useState } from 'react'
import {
  ShieldCheck,
  Building2,
  Clock,
  IndianRupee,
  Save,
  Upload,
  FileText,
  ExternalLink,
  RefreshCw,
  Camera,
  PenTool,
  CalendarOff,
  Plus,
  X,
  Stethoscope,
  MapPin,
  Phone,
  Award,
  Languages,
  Lock,
  Navigation,
  ImagePlus,
  Trash2
} from 'lucide-react'
import { STATE_MEDICAL_COUNCILS, uploadDoctorCertificate, uploadDoctorImageAsset } from '../../../utils/medicalCouncils'
import { CARE_SPECIALTIES } from '../../../utils/careIcons'
import { hasActiveReceptionSubscription, isInClinicAllowedForDoctor } from '../../../utils/receptionSubscription'
import PortalSelect from '../components/PortalSelect'
import DoctorScheduleEditor from '../components/DoctorScheduleEditor'
import DoctorSpecialtyModal from '../DoctorSpecialtyModal'
import ReceptionDeskSubscriptionCard from '../components/ReceptionDeskSubscriptionCard'
import { parseScheduleFromDoctor, to12Hour, getTodayISTDate } from '../../../utils/doctorSchedule'
import toast from 'react-hot-toast'

const LANGUAGE_CHIPS = ['Hindi', 'English', 'Urdu', 'Maithili', 'Bhojpuri', 'Bengali']

export default function DoctorProfileView({
  doctor,
  editFee,
  setEditFee,
  editTeleconsultFee,
  setEditTeleconsultFee,
  editClinicName,
  setEditClinicName,
  editClinicAddress,
  setEditClinicAddress,
  editCity,
  setEditCity,
  editPhone,
  setEditPhone,
  editQualification,
  setEditQualification,
  editSpecialtySlug,
  setEditSpecialtySlug,
  editExperienceYears,
  setEditExperienceYears,
  editBio,
  setEditBio,
  editLanguages,
  setEditLanguages,
  editAvatarUrl,
  setEditAvatarUrl,
  editSignatureUrl,
  setEditSignatureUrl,
  editBlockedDates,
  setEditBlockedDates,
  editRegNumber,
  setEditRegNumber,
  editSchedule,
  setEditSchedule,
  editCouncilState,
  setEditCouncilState,
  editHprId,
  setEditHprId,
  editCertificateUrl,
  setEditCertificateUrl,
  editClinicNotice,
  setEditClinicNotice,
  editClinicPhotos = [],
  setEditClinicPhotos,
  editClinicLogoUrl,
  setEditClinicLogoUrl,
  editClinicLat,
  setEditClinicLat,
  editClinicLng,
  setEditClinicLng,
  receptionConfig,
  subscriptionHistory,
  monthlyBookingCount = 0,
  doctorAnalytics = null,
  onSubscribeReceptionDesk,
  onToggleShowReceptionContact,
  onSaveProfile,
  isSaving
}) {
  const [isUploadingCert, setIsUploadingCert] = useState(false)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)
  const [isUploadingSig, setIsUploadingSig] = useState(false)
  const [isUploadingLogo, setIsUploadingLogo] = useState(false)
  const [isUploadingGallery, setIsUploadingGallery] = useState(false)
  const [newLeaveDate, setNewLeaveDate] = useState('')
  const [isSpecialtyOpen, setIsSpecialtyOpen] = useState(false)

  const isProDoctor = hasActiveReceptionSubscription(doctor)
  const proFeatures = receptionConfig?.features || {}
  const allowClinic = isInClinicAllowedForDoctor(doctor, proFeatures)
  const showProGps = isProDoctor && proFeatures.pro_address_map_enabled !== false
  const showProLogo = isProDoctor && proFeatures.pro_rx_branding_enabled !== false
  const showProGallery = isProDoctor && proFeatures.pro_clinic_gallery_enabled !== false
  const showProNotice = isProDoctor && proFeatures.pro_clinic_notice_enabled !== false
  const showProMediaSection = showProGps || showProLogo || showProGallery

  const isVerifiedLocked = Boolean(doctor?.is_verified)
  const selectedSpec = CARE_SPECIALTIES.find((s) => s.slug === editSpecialtySlug) || CARE_SPECIALTIES[0]
  const languagesArr = Array.isArray(editLanguages) ? editLanguages : ['Hindi', 'English']
  const blockedArr = Array.isArray(editBlockedDates) ? editBlockedDates : []

  const toggleLanguage = (lang) => {
    if (languagesArr.includes(lang)) {
      if (languagesArr.length === 1) return
      setEditLanguages(languagesArr.filter((l) => l !== lang))
    } else {
      setEditLanguages([...languagesArr, lang])
    }
  }

  const handleAddLeaveDate = () => {
    if (!newLeaveDate) return
    if (blockedArr.includes(newLeaveDate)) {
      toast('Date already marked as leave')
      return
    }
    setEditBlockedDates([...blockedArr, newLeaveDate].sort())
    setNewLeaveDate('')
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Main Form */}
      <div className="lg:col-span-2 bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-6 shadow-sm space-y-6">
        <div className="pb-4 border-b border-gray-100 dark:border-white/5">
          <h3 className="text-lg font-black text-gray-900 dark:text-white">
            {allowClinic ? 'Clinical Profile, Fees, Signature & OPD Timings' : 'Video Practice Profile, Fee & Call Timings'}
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            {allowClinic
              ? 'Keep your photo, digital signature, clinic address, leave dates, and consultation fees updated for patients on OzoCare.'
              : 'Manage your photo, digital signature, Video Consultation fee, available hours, and leave dates. In-Clinic OPD unlocks with Clinic Pro.'}
          </p>
        </div>

        <form onSubmit={onSaveProfile} className="space-y-5 text-sm">
          {/* Avatar + Digital Signature Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-gray-50/80 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10">
            <div className="flex items-center gap-3.5">
              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-emerald-600 text-white font-black flex items-center justify-center text-xl shrink-0 border border-gray-200 dark:border-white/10">
                {editAvatarUrl ? (
                  <img src={editAvatarUrl} alt="Doctor avatar" className="w-full h-full object-cover" />
                ) : (
                  (doctor?.full_name || 'D').replace(/^Dr\.?\s*/i, '').charAt(0)
                )}
              </div>
              <div className="space-y-1.5 min-w-0">
                <p className="font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                  <Camera size={14} className="text-emerald-500" /> Profile Photo
                </p>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-700 dark:text-gray-200 hover:border-emerald-500 cursor-pointer">
                  {isUploadingAvatar ? <RefreshCw size={12} className="animate-spin" /> : <Upload size={12} />}
                  <span>{isUploadingAvatar ? 'Uploading...' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={isUploadingAvatar}
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      setIsUploadingAvatar(true)
                      try {
                        const url = await uploadDoctorImageAsset(file, 'avatar')
                        setEditAvatarUrl(url)
                        toast.success('Photo uploaded! Click Save Clinical Settings to apply.')
                      } catch (err) {
                        toast.error(err.message || 'Avatar upload failed')
                      } finally {
                        setIsUploadingAvatar(false)
                        e.target.value = ''
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="w-24 h-16 rounded-2xl overflow-hidden bg-white dark:bg-black/40 border border-dashed border-gray-300 dark:border-white/20 flex items-center justify-center shrink-0 p-1">
                {editSignatureUrl ? (
                  <img src={editSignatureUrl} alt="Doctor signature" className="max-h-full max-w-full object-contain" />
                ) : (
                  <span className="text-[11px] font-bold text-gray-400 text-center px-1">No Signature</span>
                )}
              </div>
              <div className="space-y-1.5 min-w-0">
                <p className="font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                  <PenTool size={14} className="text-emerald-500" /> Rx Digital Signature
                </p>
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-700 dark:text-gray-200 hover:border-emerald-500 cursor-pointer">
                  {isUploadingSig ? <RefreshCw size={12} className="animate-spin" /> : <Upload size={12} />}
                  <span>{isUploadingSig ? 'Uploading...' : editSignatureUrl ? 'Update Sign' : 'Upload Sign PNG'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    disabled={isUploadingSig}
                    onChange={async (e) => {
                      const file = e.target.files?.[0]
                      if (!file) return
                      setIsUploadingSig(true)
                      try {
                        const url = await uploadDoctorImageAsset(file, 'signature')
                        setEditSignatureUrl(url)
                        toast.success('Signature uploaded! Click Save Clinical Settings to stamp future Rx.')
                      } catch (err) {
                        toast.error(err.message || 'Signature upload failed')
                      } finally {
                        setIsUploadingSig(false)
                        e.target.value = ''
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Verified Credentials Notice */}
          {isVerifiedLocked && (
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-500/[0.08] border border-emerald-500/25 flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-200 font-semibold">
              <Lock size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                Verified medical credentials (Degree, Specialty, Experience, Council Reg No, State Council, HPR ID &amp; Certificate) are locked. Contact Admin to update them.
              </span>
            </div>
          )}

          {/* Qualification, Specialty, Experience */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1">
                <Award size={14} className="text-emerald-500" /> Qualification
                {isVerifiedLocked && <Lock size={12} className="text-gray-400 ml-auto" />}
              </label>
              <input
                type="text"
                value={editQualification}
                onChange={(e) => setEditQualification(e.target.value)}
                disabled={isVerifiedLocked}
                placeholder="MBBS, MD"
                className={`w-full border rounded-xl p-3 text-sm font-semibold ${
                  isVerifiedLocked
                    ? 'bg-gray-100 dark:bg-white/[0.03] border-gray-200 dark:border-white/10 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                    : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-900 dark:text-white'
                }`}
              />
            </div>

            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1">
                <Stethoscope size={14} className="text-emerald-500" /> Specialty
                {isVerifiedLocked && <Lock size={12} className="text-gray-400 ml-auto" />}
              </label>
              <button
                type="button"
                disabled={isVerifiedLocked}
                onClick={() => !isVerifiedLocked && setIsSpecialtyOpen(true)}
                className={`w-full text-left border rounded-xl p-3 text-sm font-semibold truncate ${
                  isVerifiedLocked
                    ? 'bg-gray-100 dark:bg-white/[0.03] border-gray-200 dark:border-white/10 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                    : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 hover:border-emerald-500 text-gray-900 dark:text-white cursor-pointer'
                }`}
              >
                {selectedSpec.title}
              </button>
            </div>

            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1">
                <span>Experience (Years)</span>
                {isVerifiedLocked && <Lock size={12} className="text-gray-400 ml-auto" />}
              </label>
              <input
                type="number"
                min="0"
                max="70"
                value={editExperienceYears}
                onChange={(e) => setEditExperienceYears(e.target.value)}
                disabled={isVerifiedLocked}
                className={`w-full border rounded-xl p-3 text-sm font-bold ${
                  isVerifiedLocked
                    ? 'bg-gray-100 dark:bg-white/[0.03] border-gray-200 dark:border-white/10 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                    : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-900 dark:text-white'
                }`}
              />
            </div>
          </div>

          {/* Registration & State Council */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1">
                <span>State / NMC Medical Registration Number</span>
                {isVerifiedLocked && <Lock size={12} className="text-gray-400 ml-auto" />}
              </label>
              <input
                type="text"
                value={editRegNumber}
                onChange={(e) => setEditRegNumber(e.target.value)}
                disabled={isVerifiedLocked}
                className={`w-full border rounded-xl p-3 text-sm sm:text-base font-mono font-bold ${
                  isVerifiedLocked
                    ? 'bg-gray-100 dark:bg-white/[0.03] border-gray-200 dark:border-white/10 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                    : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-900 dark:text-white'
                }`}
              />
              <span className={`text-xs sm:text-sm mt-1.5 inline-flex items-center gap-1.5 font-semibold ${
                doctor?.is_verified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
              }`}>
                <ShieldCheck size={15} />
                {doctor?.is_verified
                  ? 'Verified with State / NMC Medical Council (locked)'
                  : 'Pending Verification (you can fix typos until verified)'}
              </span>
            </div>

            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1">
                <span>State Medical Council</span>
                {isVerifiedLocked && <Lock size={12} className="text-gray-400 ml-auto" />}
              </label>
              {isVerifiedLocked ? (
                <div className="w-full bg-gray-100 dark:bg-white/[0.03] border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm font-semibold text-gray-500 dark:text-gray-400 cursor-not-allowed truncate">
                  {STATE_MEDICAL_COUNCILS.find((c) => c.value === (editCouncilState || 'Bihar'))?.label || editCouncilState || 'Bihar'}
                </div>
              ) : (
                <PortalSelect
                  value={editCouncilState || 'Bihar'}
                  onChange={(nextState) => setEditCouncilState(nextState)}
                  searchable
                  searchPlaceholder="Search state medical council..."
                  options={STATE_MEDICAL_COUNCILS.map((c) => ({
                    value: c.value,
                    label: c.label,
                    icon: ShieldCheck
                  }))}
                />
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1">
                <span>ABDM HPR ID (Optional)</span>
                {isVerifiedLocked && <Lock size={12} className="text-gray-400 ml-auto" />}
              </label>
              <input
                type="text"
                placeholder={isVerifiedLocked ? 'Locked (not set)' : '14-digit Healthcare Professionals ID'}
                value={editHprId}
                onChange={(e) => setEditHprId(e.target.value)}
                disabled={isVerifiedLocked}
                className={`w-full border rounded-xl p-3 text-sm sm:text-base font-mono font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30 ${
                  isVerifiedLocked
                    ? 'bg-gray-100 dark:bg-white/[0.03] border-gray-200 dark:border-white/10 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                    : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-900 dark:text-white'
                }`}
              />
            </div>

            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1">
                <span>Council Registration Certificate</span>
                {isVerifiedLocked && <Lock size={12} className="text-gray-400 ml-auto" />}
              </label>
              {isVerifiedLocked ? (
                <div className="flex items-center gap-2">
                  <div className="flex-1 flex items-center gap-2 px-3.5 py-3 rounded-xl border border-gray-200 dark:border-white/10 bg-gray-100 dark:bg-white/[0.03] text-sm font-semibold text-gray-500 dark:text-gray-400 cursor-not-allowed">
                    <Lock size={14} />
                    <span>{editCertificateUrl ? 'Certificate Verified & Locked' : 'Locked by Verification'}</span>
                  </div>
                  {editCertificateUrl && (
                    <a
                      href={editCertificateUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-sm font-bold flex items-center gap-1.5 shrink-0"
                      title="View verified certificate"
                    >
                      <FileText size={15} />
                      <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <label className="flex-1 flex items-center justify-center gap-2 px-3.5 py-3 rounded-xl border border-dashed border-gray-300 dark:border-white/20 bg-gray-50 dark:bg-white/5 hover:border-emerald-500 text-sm font-bold text-gray-700 dark:text-gray-200 cursor-pointer transition-colors">
                    {isUploadingCert ? (
                      <>
                        <RefreshCw size={15} className="animate-spin text-emerald-500" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Upload size={15} className="text-emerald-500" />
                        <span>{editCertificateUrl ? 'Replace Certificate' : 'Upload Certificate'}</span>
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      className="hidden"
                      disabled={isUploadingCert}
                      onChange={async (e) => {
                        const file = e.target.files?.[0]
                        if (!file) return
                        setIsUploadingCert(true)
                        try {
                          const url = await uploadDoctorCertificate(file)
                          setEditCertificateUrl(url)
                          toast.success('Certificate uploaded! Click Save Clinical Settings to apply.')
                        } catch (err) {
                          toast.error(err.message || 'Upload failed')
                        } finally {
                          setIsUploadingCert(false)
                          e.target.value = ''
                        }
                      }}
                    />
                  </label>
                  {editCertificateUrl && (
                    <a
                      href={editCertificateUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-3 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-sm font-bold flex items-center gap-1.5 shrink-0"
                      title="View uploaded certificate"
                    >
                      <FileText size={15} />
                      <ExternalLink size={13} />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className={`grid grid-cols-1 ${allowClinic ? 'sm:grid-cols-2' : ''} gap-4`}>
            {allowClinic && (
              <div>
                <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1.5">
                  <IndianRupee size={14} className="text-emerald-500" /> In-Clinic OPD Fee (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  value={editFee}
                  onChange={(e) => setEditFee(e.target.value)}
                  className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>
            )}

            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1.5">
                <IndianRupee size={14} className="text-sky-500" /> Video Teleconsult Fee (₹)
              </label>
              <input
                type="number"
                min="0"
                value={editTeleconsultFee}
                onChange={(e) => setEditTeleconsultFee(e.target.value)}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1.5">
                <Building2 size={14} className="text-emerald-500" /> Clinic / Hospital Name
              </label>
              <input
                type="text"
                value={editClinicName}
                onChange={(e) => setEditClinicName(e.target.value)}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1">
                  <MapPin size={14} className="text-emerald-500" /> City
                </label>
                <input
                  type="text"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white font-semibold"
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5 flex items-center gap-1">
                  <Phone size={14} className="text-emerald-500" /> Contact Phone
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white font-mono font-semibold"
                />
              </div>
            </div>
          </div>

          {allowClinic && (
            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                Clinic Address &amp; Landmark
              </label>
              <textarea
                rows={2}
                value={editClinicAddress}
                onChange={(e) => setEditClinicAddress(e.target.value)}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm sm:text-base text-gray-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          )}

            {/* Public Clinic Reception Desk Paid Add-On (Address, Map, Call, Gallery, Branding & Analytics) */}
            <ReceptionDeskSubscriptionCard
              doctor={doctor}
              receptionConfig={receptionConfig}
              subscriptionHistory={subscriptionHistory}
              monthlyBookingCount={monthlyBookingCount}
              doctorAnalytics={doctorAnalytics}
              onSubscribe={onSubscribeReceptionDesk}
              onToggleShow={onToggleShowReceptionContact}
            />

            {!isProDoctor && proFeatures.require_pro_for_in_clinic !== false && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2 font-semibold">
                <Lock size={14} className="text-amber-500 shrink-0" />
                <span>
                  On Free Tier, patients see only your <strong>Clinic Name + Video Call Timings &amp; Video Booking</strong>. Activate Clinic Pro above to unlock In-Clinic OPD bookings &amp; public street address.
                </span>
              </div>
            )}

            {/* Clinic GPS Coordinates, Logo & Photo Gallery (Only shown when Clinic Pro is active) */}
            {showProMediaSection && (
            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 space-y-4">
              {showProGps && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <label className="font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5 text-sm">
                        <Navigation size={14} className="text-teal-500" />
                        <span>Exact Clinic GPS Coordinates</span>
                        <span className="text-[11px] font-semibold text-teal-600 dark:text-teal-400">(Clinic Pro)</span>
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!navigator.geolocation) {
                          toast.error('GPS geolocation is not supported on this browser')
                          return
                        }
                        navigator.geolocation.getCurrentPosition(
                          (pos) => {
                            setEditClinicLat?.(pos.coords.latitude.toFixed(6))
                            setEditClinicLng?.(pos.coords.longitude.toFixed(6))
                            toast.success('GPS location captured! Click Save Clinical Settings to store.')
                          },
                          () => toast.error('Could not fetch GPS location. Allow location access or enter manually.')
                        )
                      }}
                      className="px-3 py-1.5 rounded-xl bg-teal-600/15 hover:bg-teal-600/25 text-teal-700 dark:text-teal-300 border border-teal-500/30 text-xs font-black flex items-center gap-1.5 cursor-pointer"
                    >
                      <MapPin size={12} />
                      <span>Use My Clinic GPS</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">Latitude (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. 24.750123"
                        value={editClinicLat ?? ''}
                        onChange={(e) => setEditClinicLat?.(e.target.value)}
                        className="w-full bg-white dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-mono font-semibold text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-gray-500 dark:text-gray-400 block mb-1">Longitude (Optional)</label>
                      <input
                        type="text"
                        placeholder="e.g. 84.374812"
                        value={editClinicLng ?? ''}
                        onChange={(e) => setEditClinicLng?.(e.target.value)}
                        className="w-full bg-white dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3 py-2 text-xs font-mono font-semibold text-gray-900 dark:text-white"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Rx Clinic Logo & Gallery Photos */}
              {(showProLogo || showProGallery) && (
              <div className={`grid grid-cols-1 ${showProLogo && showProGallery ? 'sm:grid-cols-2' : ''} gap-4 ${showProGps ? 'pt-2 border-t border-gray-200/70 dark:border-white/5' : ''}`}>
                {showProLogo && (
                <div className="space-y-2">
                  <span className="text-xs font-bold text-gray-700 dark:text-gray-300 block">
                    Clinic Letterhead Logo (Digital Rx Branding)
                  </span>
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-xl bg-white dark:bg-black/30 border border-dashed border-gray-300 dark:border-white/20 flex items-center justify-center overflow-hidden shrink-0 p-1">
                      {editClinicLogoUrl ? (
                        <img src={editClinicLogoUrl} alt="Clinic Logo" className="max-h-full max-w-full object-contain" />
                      ) : (
                        <Building2 size={18} className="text-gray-400" />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-700 dark:text-gray-200 hover:border-teal-500 cursor-pointer">
                        {isUploadingLogo ? <RefreshCw size={12} className="animate-spin" /> : <Upload size={12} />}
                        <span>{isUploadingLogo ? 'Uploading...' : editClinicLogoUrl ? 'Change Logo' : 'Upload Logo'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          disabled={isUploadingLogo}
                          onChange={async (e) => {
                            const file = e.target.files?.[0]
                            if (!file) return
                            setIsUploadingLogo(true)
                            try {
                              const url = await uploadDoctorImageAsset(file, 'clinic-logo')
                              setEditClinicLogoUrl?.(url)
                              toast.success('Clinic Logo uploaded! Save Clinical Settings to apply.')
                            } catch (err) {
                              toast.error(err.message || 'Logo upload failed')
                            } finally {
                              setIsUploadingLogo(false)
                              e.target.value = ''
                            }
                          }}
                        />
                      </label>
                      {editClinicLogoUrl && (
                        <button
                          type="button"
                          onClick={() => setEditClinicLogoUrl?.('')}
                          className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 cursor-pointer"
                          title="Remove logo"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                )}

                {showProGallery && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                      Clinic Photos ({(editClinicPhotos || []).length}/4)
                    </span>
                    {(editClinicPhotos || []).length < 4 && (
                      <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/10 text-[11px] font-bold text-gray-700 dark:text-gray-200 hover:border-teal-500 cursor-pointer">
                        {isUploadingGallery ? <RefreshCw size={11} className="animate-spin" /> : <ImagePlus size={12} className="text-teal-500" />}
                        <span>{isUploadingGallery ? 'Adding...' : 'Add Photo'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          disabled={isUploadingGallery}
                          onChange={async (e) => {
                            const file = e.target.files?.[0]
                            if (!file) return
                            setIsUploadingGallery(true)
                            try {
                              const url = await uploadDoctorImageAsset(file, 'clinic-photo')
                              setEditClinicPhotos?.((prev) => [...(Array.isArray(prev) ? prev : []), url].slice(0, 4))
                              toast.success('Photo added! Save Clinical Settings to publish.')
                            } catch (err) {
                              toast.error(err.message || 'Gallery upload failed')
                            } finally {
                              setIsUploadingGallery(false)
                              e.target.value = ''
                            }
                          }}
                        />
                      </label>
                    )}
                  </div>

                  {(editClinicPhotos || []).length === 0 ? (
                    <p className="text-[11px] text-gray-400">Upload up to 4 clinic interior/reception photos.</p>
                  ) : (
                    <div className="grid grid-cols-4 gap-2">
                      {editClinicPhotos.map((photoUrl, idx) => (
                        <div key={idx} className="relative group aspect-square rounded-xl overflow-hidden border border-gray-200 dark:border-white/15 bg-black/20">
                          <img src={photoUrl} alt={`Clinic ${idx + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setEditClinicPhotos?.((prev) => prev.filter((_, i) => i !== idx))}
                            className="absolute top-1 right-1 p-1 rounded-md bg-black/70 text-white opacity-90 hover:bg-rose-600 cursor-pointer"
                            title="Remove photo"
                          >
                            <X size={10} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                )}
              </div>
              )}
            </div>
            )}

            {showProNotice && (
            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                Public Clinic Notice / Announcement <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">(Clinic Pro Feature)</span>
              </label>
              <input
                type="text"
                maxLength={160}
                placeholder="e.g. Walk-in emergencies open • Free Sugar Checkup every Sunday 9–11 AM"
                value={editClinicNotice || ''}
                onChange={(e) => setEditClinicNotice && setEditClinicNotice(e.target.value)}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>
            )}

          {/* Bio & Languages */}
          <div className="space-y-3">
            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                About Doctor / Clinical Bio (Shown to Patients)
              </label>
              <textarea
                rows={2}
                placeholder="Brief summary of clinical expertise, hospital attachments, and patient focus..."
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white"
              />
            </div>

            <div>
              <label className="font-bold text-gray-700 dark:text-gray-300 mb-1.5 flex items-center gap-1.5">
                <Languages size={14} className="text-emerald-500" /> Languages Spoken
              </label>
              <div className="flex flex-wrap gap-1.5">
                {LANGUAGE_CHIPS.map((lang) => {
                  const active = languagesArr.includes(lang)
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => toggleLanguage(lang)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      {active ? '✓ ' : ''}{lang}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-gray-100 dark:border-white/5 space-y-2">
            <label className="font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5 text-base">
              <Clock size={16} className="text-emerald-500" /> {allowClinic ? 'Clinic & Video Call Timings' : 'Video Call Timings'}
            </label>
            <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400">
              {allowClinic
                ? 'Set separate hours and patient limits for Clinic Visits and Video Calls.'
                : 'Set your available days, Video Call hours, and patient limit per session.'}
            </p>
            <DoctorScheduleEditor
              allowClinic={allowClinic}
              schedule={editSchedule || parseScheduleFromDoctor(doctor)}
              onChange={setEditSchedule}
            />
          </div>

          {/* Holiday / Leave Blocked Dates */}
          <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-500/[0.05] border border-amber-200/80 dark:border-amber-500/20 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                  <CalendarOff size={15} className="text-amber-600 dark:text-amber-400" /> Leave / Holiday Dates
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Block specific dates so patients cannot book tokens while you are away.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  min={getTodayISTDate()}
                  value={newLeaveDate}
                  onChange={(e) => setNewLeaveDate(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-black/30 border border-gray-200 dark:border-white/10 text-xs font-semibold text-gray-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAddLeaveDate}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus size={13} /> Block Date
                </button>
              </div>
            </div>

            {blockedArr.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {blockedArr.map((dt) => (
                  <span
                    key={dt}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-white/10 border border-amber-300 dark:border-amber-500/30 text-xs font-bold text-amber-800 dark:text-amber-300"
                  >
                    {dt}
                    <button
                      type="button"
                      onClick={() => setEditBlockedDates(blockedArr.filter((x) => x !== dt))}
                      className="text-gray-400 hover:text-rose-500 cursor-pointer"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-bold text-sm shadow-md flex items-center gap-2 cursor-pointer disabled:opacity-60"
          >
            <Save size={16} /> {isSaving ? 'Saving...' : 'Save Clinical Settings'}
          </button>
        </form>
      </div>

      {/* Practitioner Credential Summary Card */}
      <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-6 shadow-sm space-y-4 h-fit">
        <h4 className="text-base font-black text-gray-900 dark:text-white">Practitioner Snapshot</h4>
        <div className="space-y-3 text-sm">
          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5">
            <span className="text-gray-400 block text-xs uppercase font-bold mb-0.5">Doctor Name</span>
            <span className="font-black text-gray-900 dark:text-white text-base">
              {doctor?.full_name?.startsWith('Dr.') ? doctor.full_name : `Dr. ${doctor?.full_name || ''}`}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5">
            <span className="text-gray-400 block text-xs uppercase font-bold mb-0.5">Qualification &amp; Specialty</span>
            <span className="font-bold text-gray-800 dark:text-gray-200">
              {editQualification || doctor?.qualification || 'MBBS'} • {selectedSpec.title}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5">
            <span className="text-gray-400 block text-xs uppercase font-bold mb-0.5">City &amp; Contact</span>
            <span className="font-bold text-gray-800 dark:text-gray-200 block">
              {editCity || doctor?.city || 'Local Hub'} • {editPhone || doctor?.phone || 'N/A'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5 space-y-1">
            <span className="text-gray-400 block text-xs uppercase font-bold">Timings</span>
            <span className="font-bold text-gray-800 dark:text-gray-200 block">
              {(editSchedule?.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']).join(', ')}
            </span>
            {allowClinic && (
              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold block">
                Clinic: {editSchedule?.morningEnabled ? `${to12Hour(editSchedule.morningStart)}–${to12Hour(editSchedule.morningEnd)}` : 'Off'}
                {' • '}
                {editSchedule?.eveningEnabled ? `${to12Hour(editSchedule.eveningStart)}–${to12Hour(editSchedule.eveningEnd)}` : 'Off'}
              </span>
            )}
            <span className="text-xs text-sky-600 dark:text-sky-400 font-semibold block">
              Video: {editSchedule?.videoEnabled === false
                ? 'Off'
                : allowClinic && editSchedule?.videoSameAsClinic !== false
                ? 'Same as Clinic'
                : [
                    editSchedule?.videoMorningEnabled ? `${to12Hour(editSchedule.videoMorningStart)}–${to12Hour(editSchedule.videoMorningEnd)}` : null,
                    editSchedule?.videoEveningEnabled ? `${to12Hour(editSchedule.videoEveningStart)}–${to12Hour(editSchedule.videoEveningEnd)}` : null
                  ].filter(Boolean).join(' • ') || 'Off'}
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-100 dark:border-white/5">
            <span className="text-gray-400 block text-xs uppercase font-bold mb-0.5">Total Consulted</span>
            <span className="font-black text-emerald-600 dark:text-emerald-400 text-lg">
              {doctor?.total_patients_consulted || 0} Patients
            </span>
          </div>
        </div>
      </div>

      <DoctorSpecialtyModal
        isOpen={isSpecialtyOpen}
        onClose={() => setIsSpecialtyOpen(false)}
        selectedSlug={editSpecialtySlug}
        onSelect={(slug) => setEditSpecialtySlug(slug)}
      />
    </div>
  )
}