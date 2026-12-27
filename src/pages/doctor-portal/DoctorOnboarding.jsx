import React, { useState } from 'react'
import {
  User,
  Stethoscope,
  Award,
  ShieldCheck,
  Clock,
  Building2,
  MapPin,
  Phone,
  IndianRupee,
  Video,
  Camera,
  ArrowLeft,
  ChevronRight,
  Check,
  RefreshCw,
  Search,
  Upload,
  FileText,
  Info,
  X
} from 'lucide-react'
import { CARE_SPECIALTIES } from '../../utils/careIcons'
import { STATE_MEDICAL_COUNCILS, uploadDoctorCertificate, uploadDoctorImageAsset } from '../../utils/medicalCouncils'
import DoctorSpecialtyModal from './DoctorSpecialtyModal'
import PortalSelect from './components/PortalSelect'
import DoctorScheduleEditor from './components/DoctorScheduleEditor'
import { parseScheduleFromDoctor } from '../../utils/doctorSchedule'
import toast from 'react-hot-toast'

function InfoTip({ title, text }) {
  return (
    <span className="relative inline-flex items-center group/tip align-middle">
      <button
        type="button"
        aria-label={title || 'Info'}
        className="w-4 h-4 rounded-full text-gray-400 hover:text-emerald-600 dark:hover:text-emerald-400 flex items-center justify-center transition-colors cursor-help"
      >
        <Info className="w-3.5 h-3.5" />
      </button>
      <span className="pointer-events-none opacity-0 group-hover/tip:opacity-100 group-focus-within/tip:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-56 p-2.5 rounded-xl bg-gray-900 dark:bg-[#1f1f24] text-white border border-white/10 shadow-xl text-[11px] leading-relaxed z-40 text-left font-normal normal-case tracking-normal">
        {title && <span className="font-bold block text-emerald-400 mb-0.5">{title}</span>}
        {text}
      </span>
    </span>
  )
}

const STEPS = [
  { id: 1, label: 'Credentials' },
  { id: 2, label: 'Clinic' },
  { id: 3, label: 'Practice' }
]

const FIELD_CLS =
  'w-full bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 rounded-xl py-2.5 pl-9 pr-3 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-gray-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 transition-colors font-medium'

const LABEL_CLS =
  'text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400 flex items-center gap-1.5 mb-1'

export default function DoctorOnboarding({
  user,
  onboardForm,
  setOnboardForm,
  handleCompleteOnboarding,
  isOnboarding,
  formatDoctorName,
  requireProForClinic = true
}) {
  const [step, setStep] = useState(1)
  const [isSpecialtyModalOpen, setIsSpecialtyModalOpen] = useState(false)
  const [isUploadingCert, setIsUploadingCert] = useState(false)
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false)

  const selectedSpecialty = CARE_SPECIALTIES.find((s) => s.slug === onboardForm.specialty_slug) || CARE_SPECIALTIES[0]

  const quickCities = ['Bhagalpur', 'Aurangabad', 'Patna', 'Gaya', 'Darbhanga']
  const qualificationChips = ['MBBS', 'MD', 'MS', 'DNB', 'BAMS', 'BHMS', 'BUMS', 'BNYS', 'BDS', 'BPT']
  const avatarPresets = [
    { id: 'male1', url: 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=256&h=256&fit=crop&crop=faces', label: 'Doctor 1' },
    { id: 'female1', url: 'https://images.unsplash.com/photo-1594824813586-2a6234eb1a47?w=256&h=256&fit=crop&crop=faces', label: 'Doctor 2' },
    { id: 'male2', url: 'https://images.unsplash.com/photo-1537368910025-700350fe46c7?w=256&h=256&fit=crop&crop=faces', label: 'Specialist 1' },
    { id: 'female2', url: 'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?w=256&h=256&fit=crop&crop=faces', label: 'Specialist 2' }
  ]

  const validateStep1 = () => {
    if (!onboardForm.full_name?.trim()) {
      toast.error('Enter your full name')
      return false
    }
    if (!onboardForm.qualification?.trim()) {
      toast.error('Enter medical qualification (e.g. MBBS)')
      return false
    }
    if (!onboardForm.council_state?.trim()) {
      toast.error('Select State Medical Council')
      return false
    }
    if (!onboardForm.council_registration_number?.trim()) {
      toast.error('Enter Medical Council / NMC Reg. No')
      return false
    }
    if (!onboardForm.council_certificate_url?.trim()) {
      toast.error('Upload registration certificate (Photo or PDF)')
      return false
    }
    return true
  }

  const validateStep2 = () => {
    if (!onboardForm.clinic_name?.trim()) {
      toast.error('Enter clinic or hospital name')
      return false
    }
    if (!onboardForm.city?.trim()) {
      toast.error('Enter operating city')
      return false
    }
    const phoneDigits = String(onboardForm.phone || '').replace(/\D/g, '')
    if (phoneDigits.length < 10) {
      toast.error('Enter a valid 10-digit mobile number')
      return false
    }
    return true
  }

  const nextStep = () => {
    if (step === 1 && !validateStep1()) return
    if (step === 2 && !validateStep2()) return
    setStep((s) => Math.min(3, s + 1))
  }

  const prevStep = () => setStep((s) => Math.max(1, s - 1))

  const goToStep = (target) => {
    if (target === step) return
    if (target < step) {
      setStep(target)
      return
    }
    if (step <= 1 && target > 1 && !validateStep1()) return
    if (step <= 2 && target > 2 && !validateStep2()) return
    setStep(target)
  }

  return (
    <div className="w-full max-w-3xl mx-auto bg-white/95 dark:bg-[#141416]/95 backdrop-blur-xl border border-gray-200/80 dark:border-white/[0.08] rounded-3xl p-4 sm:p-6 shadow-2xl transition-all duration-300 relative z-10">
      {/* Compact Header + Inline Stepper */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-gray-100 dark:border-white/[0.07]">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-emerald-600 text-white shadow-sm shrink-0">
            <Stethoscope className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black text-gray-900 dark:text-white font-display tracking-tight flex items-center gap-1.5">
              <span>Doctor Verification</span>
              <InfoTip
                title="OzoSarthi Verification"
                text="Submitted NMC/State Council credentials are reviewed before activating your verified practice profile."
              />
            </h2>
            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
              Step {step} of 3 • {STEPS[step - 1].label}
            </p>
          </div>
        </div>

        {/* Inline Step Pills */}
        <div className="grid grid-cols-3 gap-1.5 bg-gray-100/80 dark:bg-white/[0.04] p-1 rounded-xl border border-gray-200/60 dark:border-white/[0.06]">
          {STEPS.map((item) => {
            const active = step === item.id
            const done = step > item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => goToStep(item.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : done
                    ? 'text-emerald-600 dark:text-emerald-400 hover:bg-white/70 dark:hover:bg-white/5'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                <span className={`w-4 h-4 rounded-full text-[10px] font-black flex items-center justify-center shrink-0 ${
                  active
                    ? 'bg-white/20 text-white'
                    : done
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-gray-200/80 dark:bg-white/10 text-gray-500 dark:text-gray-400'
                }`}>
                  {done ? <Check className="w-2.5 h-2.5" /> : item.id}
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      <form onSubmit={handleCompleteOnboarding}>
        {/* STEP 1: Medical Credentials */}
        {step === 1 && (
          <div className="space-y-3.5 animate-fadeIn">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Full Name */}
              <div>
                <label className={LABEL_CLS}>Full Name *</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="As in medical council"
                    required
                    value={onboardForm.full_name}
                    onChange={(e) => setOnboardForm({ ...onboardForm, full_name: e.target.value })}
                    onBlur={() => {
                      if (onboardForm.full_name && formatDoctorName) {
                        setOnboardForm((prev) => ({ ...prev, full_name: formatDoctorName(prev.full_name) }))
                      }
                    }}
                    className={FIELD_CLS}
                  />
                </div>
              </div>

              {/* Specialty */}
              <div>
                <label className={LABEL_CLS}>Specialty *</label>
                <button
                  type="button"
                  onClick={() => setIsSpecialtyModalOpen(true)}
                  className="w-full bg-gray-50 dark:bg-white/[0.03] hover:bg-gray-100 dark:hover:bg-white/[0.06] border border-gray-200/80 dark:border-white/10 rounded-xl py-2.5 px-3 text-left transition-all flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span className="text-sm font-bold text-gray-900 dark:text-white truncate">
                    {selectedSpecialty.title}
                  </span>
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1 shrink-0">
                    <Search className="w-3.5 h-3.5" />
                    <span>Change</span>
                  </span>
                </button>
              </div>

              {/* Qualification + Compact Quick Chips */}
              <div>
                <label className={LABEL_CLS}>Degree *</label>
                <div className="relative">
                  <Award className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="e.g. MBBS, MD"
                    required
                    value={onboardForm.qualification}
                    onChange={(e) => setOnboardForm({ ...onboardForm, qualification: e.target.value })}
                    className={FIELD_CLS}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1 mt-1.5">
                  {qualificationChips.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        const current = onboardForm.qualification || ''
                        if (!current.includes(q)) {
                          setOnboardForm({
                            ...onboardForm,
                            qualification: current ? `${current}, ${q}` : q
                          })
                        }
                      }}
                      className="px-2 py-0.5 rounded-md bg-gray-100 dark:bg-white/[0.05] hover:bg-emerald-500/15 border border-gray-200/80 dark:border-white/10 text-[11px] font-bold text-gray-600 dark:text-gray-300 transition-colors cursor-pointer"
                    >
                      +{q}
                    </button>
                  ))}
                </div>
              </div>

              {/* Experience & HPR ID */}
              <div className="grid grid-cols-2 gap-2.5 self-start">
                <div>
                  <label className={LABEL_CLS}>Exp. (Yrs)</label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="number"
                      min="1"
                      max="60"
                      placeholder="e.g. 5"
                      value={onboardForm.experience_years}
                      onChange={(e) => setOnboardForm({ ...onboardForm, experience_years: e.target.value })}
                      className={FIELD_CLS}
                    />
                  </div>
                </div>

                <div>
                  <label className={LABEL_CLS}>
                    <span>HPR ID</span>
                    <InfoTip title="ABDM HPR ID" text="Optional 14-digit Healthcare Professionals Registry ID." />
                  </label>
                  <div className="relative">
                    <Award className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Optional"
                      value={onboardForm.hpr_id || ''}
                      onChange={(e) => setOnboardForm({ ...onboardForm, hpr_id: e.target.value })}
                      className={`${FIELD_CLS} font-mono`}
                    />
                  </div>
                </div>
              </div>

              {/* State Medical Council */}
              <div>
                <label className={LABEL_CLS}>State Council *</label>
                <PortalSelect
                  value={onboardForm.council_state || 'Bihar'}
                  onChange={(nextState) => setOnboardForm({ ...onboardForm, council_state: nextState })}
                  searchable
                  searchPlaceholder="Search state council..."
                  buttonClassName="rounded-xl py-2.5 px-3 text-sm bg-gray-50 dark:bg-white/[0.03] border-gray-200/80 dark:border-white/10"
                  options={STATE_MEDICAL_COUNCILS.map((c) => ({
                    value: c.value,
                    label: c.label,
                    icon: ShieldCheck
                  }))}
                />
              </div>

              {/* Council / NMC Reg No */}
              <div>
                <label className={LABEL_CLS}>NMC / Reg. No *</label>
                <div className="relative">
                  <ShieldCheck className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="e.g. BR-49201"
                    required
                    value={onboardForm.council_registration_number}
                    onChange={(e) => setOnboardForm({ ...onboardForm, council_registration_number: e.target.value })}
                    className={`${FIELD_CLS} font-mono`}
                  />
                </div>
              </div>

              {/* Certificate Upload (Full Width Compact Strip) */}
              <div className="md:col-span-2">
                <label className={LABEL_CLS}>
                  <span>Registration Certificate *</span>
                  <InfoTip title="Accepted Formats" text="Upload a clear JPG, PNG, or PDF of your Medical Council certificate (max 10MB)." />
                </label>
                {onboardForm.council_certificate_url ? (
                  <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="text-xs font-bold text-emerald-800 dark:text-emerald-200 truncate">
                        Certificate Uploaded
                      </span>
                      <a
                        href={onboardForm.council_certificate_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline shrink-0"
                      >
                        Preview
                      </a>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOnboardForm({ ...onboardForm, council_certificate_url: '' })}
                      className="p-1 rounded-lg text-gray-500 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      title="Remove certificate"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl border border-dashed border-gray-300 dark:border-white/20 bg-gray-50 dark:bg-white/[0.02] hover:border-emerald-500/70 hover:bg-emerald-50/40 dark:hover:bg-emerald-500/5 transition-all cursor-pointer text-xs font-bold text-gray-600 dark:text-gray-300">
                    {isUploadingCert ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin text-emerald-600" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Upload Certificate (JPG, PNG, PDF)</span>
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
                          setOnboardForm((prev) => ({ ...prev, council_certificate_url: url }))
                          toast.success('Certificate uploaded!')
                        } catch (err) {
                          toast.error(err.message || 'Upload failed')
                        } finally {
                          setIsUploadingCert(false)
                          e.target.value = ''
                        }
                      }}
                    />
                  </label>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={nextStep}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg shadow-emerald-600/20 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Continue</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 2: Clinic & Contact */}
        {step === 2 && (
          <div className="space-y-4 animate-fadeIn">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div>
                <label className={LABEL_CLS}>Clinic / Hospital *</label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Clinic or chamber name"
                    required
                    value={onboardForm.clinic_name}
                    onChange={(e) => setOnboardForm({ ...onboardForm, clinic_name: e.target.value })}
                    className={FIELD_CLS}
                  />
                </div>
              </div>

              <div>
                <label className={LABEL_CLS}>Contact Phone *</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                  <input
                    type="tel"
                    placeholder="10-digit mobile number"
                    required
                    value={onboardForm.phone}
                    onChange={(e) => setOnboardForm({ ...onboardForm, phone: e.target.value })}
                    className={FIELD_CLS}
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className={LABEL_CLS}>City *</label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative flex-1">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Operating city"
                      required
                      value={onboardForm.city}
                      onChange={(e) => setOnboardForm({ ...onboardForm, city: e.target.value })}
                      className={FIELD_CLS}
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {quickCities.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setOnboardForm({ ...onboardForm, city: c })}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          onboardForm.city?.toLowerCase() === c.toLowerCase()
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-gray-100 dark:bg-white/[0.04] text-gray-600 dark:text-gray-300 border-gray-200/80 dark:border-white/10 hover:border-gray-300'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {!requireProForClinic && (
                <div className="md:col-span-2">
                  <label className={LABEL_CLS}>Clinic Address</label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="text"
                      placeholder="Full address & landmark"
                      value={onboardForm.clinic_address}
                      onChange={(e) => setOnboardForm({ ...onboardForm, clinic_address: e.target.value })}
                      className={FIELD_CLS}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={prevStep}
                className="px-5 py-3 rounded-xl bg-gray-100 dark:bg-white/[0.04] hover:bg-gray-200/80 dark:hover:bg-white/[0.08] text-gray-700 dark:text-gray-200 font-bold text-sm border border-gray-200/80 dark:border-white/10 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <button
                type="button"
                onClick={nextStep}
                className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg shadow-emerald-600/20 active:scale-[0.99] transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Continue</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3: Fees, Hours & Profile Photo */}
        {step === 3 && (
          <div className="space-y-4 animate-fadeIn">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
              {/* Left Column: Fees & Avatar */}
              <div className="md:col-span-5 space-y-3.5">
                {!requireProForClinic && (
                  <div>
                    <label className={LABEL_CLS}>Clinic OPD Fee (₹) *</label>
                    <div className="relative">
                      <IndianRupee className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                      <input
                        type="number"
                        min="0"
                        step="50"
                        placeholder="500"
                        required
                        value={onboardForm.consultation_fee}
                        onChange={(e) => setOnboardForm({ ...onboardForm, consultation_fee: e.target.value })}
                        className={`${FIELD_CLS} font-mono font-bold`}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {[300, 500, 700, 1000].map((fee) => (
                        <button
                          key={fee}
                          type="button"
                          onClick={() => setOnboardForm({ ...onboardForm, consultation_fee: fee })}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                            Number(onboardForm.consultation_fee) === fee
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-gray-100 dark:bg-white/[0.04] text-gray-600 dark:text-gray-300 border-gray-200/80 dark:border-white/10'
                          }`}
                        >
                          ₹{fee}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className={LABEL_CLS}>Video Consult Fee (₹) *</label>
                  <div className="relative">
                    <Video className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                    <input
                      type="number"
                      min="0"
                      step="50"
                      placeholder="450"
                      required
                      value={onboardForm.teleconsult_fee}
                      onChange={(e) => setOnboardForm({
                        ...onboardForm,
                        teleconsult_fee: e.target.value,
                        ...(requireProForClinic ? { consultation_fee: e.target.value } : {})
                      })}
                      className={`${FIELD_CLS} font-mono font-bold`}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {[300, 450, 600, 800].map((fee) => (
                      <button
                        key={fee}
                        type="button"
                        onClick={() => setOnboardForm({
                          ...onboardForm,
                          teleconsult_fee: fee,
                          ...(requireProForClinic ? { consultation_fee: fee } : {})
                        })}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                          Number(onboardForm.teleconsult_fee) === fee
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-gray-100 dark:bg-white/[0.04] text-gray-600 dark:text-gray-300 border-gray-200/80 dark:border-white/10'
                        }`}
                      >
                        ₹{fee}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Compact Profile Photo Picker */}
                <div className="pt-2 border-t border-gray-100 dark:border-white/[0.07] space-y-2">
                  <label className={LABEL_CLS}>Profile Photo (Optional)</label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {avatarPresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setOnboardForm({ ...onboardForm, avatar_url: preset.url })}
                        className={`w-10 h-10 rounded-xl overflow-hidden border-2 transition-all p-0.5 cursor-pointer ${
                          onboardForm.avatar_url === preset.url
                            ? 'border-emerald-500 ring-2 ring-emerald-500/25'
                            : 'border-gray-200 dark:border-white/10 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img src={preset.url} alt={preset.label} className="w-full h-full object-cover rounded-lg" />
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setOnboardForm({ ...onboardForm, avatar_url: '' })}
                      className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                        !onboardForm.avatar_url
                          ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
                          : 'border-gray-200/80 dark:border-white/10 text-gray-500 hover:text-gray-800 dark:hover:text-white'
                      }`}
                    >
                      Initials
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative flex-1">
                      <Camera className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
                      <input
                        type="url"
                        placeholder="Image URL"
                        value={onboardForm.avatar_url}
                        onChange={(e) => setOnboardForm({ ...onboardForm, avatar_url: e.target.value })}
                        className="w-full bg-gray-50 dark:bg-white/[0.03] border border-gray-200/80 dark:border-white/10 rounded-xl py-2 pl-8 pr-2.5 text-xs text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                    <label className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-xs font-bold cursor-pointer shrink-0 hover:bg-emerald-100/80">
                      {isUploadingAvatar ? '...' : 'Upload'}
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
                            setOnboardForm((prev) => ({ ...prev, avatar_url: url }))
                            toast.success('Photo uploaded!')
                          } catch (err) {
                            toast.error(err.message || 'Upload failed')
                          } finally {
                            setIsUploadingAvatar(false)
                            e.target.value = ''
                          }
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Right Column: Schedule */}
              <div className="md:col-span-7">
                <label className={LABEL_CLS}>
                  <span>{requireProForClinic ? 'Video Timings' : 'OPD & Video Timings'}</span>
                  <InfoTip title="Consultation Hours" text="Set active weekdays, time slots, and max patients per session." />
                </label>
                <div className="max-h-[310px] overflow-y-auto pr-1">
                  <DoctorScheduleEditor
                    compact
                    allowClinic={!requireProForClinic}
                    schedule={onboardForm.schedule || parseScheduleFromDoctor(null)}
                    onChange={(nextSched) => setOnboardForm({ ...onboardForm, schedule: nextSched })}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 pt-2 border-t border-gray-100 dark:border-white/[0.07]">
              <button
                type="button"
                onClick={prevStep}
                className="px-5 py-3 rounded-xl bg-gray-100 dark:bg-white/[0.04] hover:bg-gray-200/80 dark:hover:bg-white/[0.08] text-gray-700 dark:text-gray-200 font-bold text-sm border border-gray-200/80 dark:border-white/10 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                disabled={isOnboarding}
                className="flex-1 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm shadow-lg shadow-emerald-600/20 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isOnboarding ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Activating...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Activate Practice</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </form>

      {/* Searchable Medical Specialty Modal */}
      <DoctorSpecialtyModal
        isOpen={isSpecialtyModalOpen}
        onClose={() => setIsSpecialtyModalOpen(false)}
        selectedSlug={onboardForm.specialty_slug}
        onSelect={(slug) => setOnboardForm((prev) => ({ ...prev, specialty_slug: slug }))}
      />
    </div>
  )
}
