import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Heart,
  Palette,
  ShieldCheck,
  Stethoscope,
  Pill,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  MapPin,
  Calendar,
  Building2,
  RefreshCw,
  Sparkles,
  Save,
  Check,
  Award,
  Phone,
  FileText,
  Plus,
  X,
  ExternalLink,
  Copy,
  Search,
  Eye,
  Upload,
  Video,
  Paperclip,
  ChevronRight,
  IndianRupee,
  Mic,
  Download,
  Trash2,
  Headphones,
  MessageCircle,
  Send,
  AlertTriangle,
  Pencil
} from 'lucide-react'
import { supabaseAdmin as supabase } from '../../lib/supabase'
import { fetchPrimaryStorageUsage, getRecordingPlaybackUrl, deleteStoredRecording } from '../../utils/careVault'
import { useCareStore } from '../../stores/careStore'
import { useLocationStore } from '../../stores/locationStore'
import { CARE_SPECIALTIES } from '../../utils/careIcons'
import { hasActiveReceptionSubscription, getReceptionDaysRemaining } from '../../utils/receptionSubscription'
import {
  NMC_IMR_URL,
  NMC_NMR_URL,
  ABDM_HPR_URL,
  STATE_MEDICAL_COUNCILS,
  getCouncilVerificationLinks,
  uploadDoctorCertificate
} from '../../utils/medicalCouncils'
import toast from 'react-hot-toast'

const THEME_PRESETS = [
  {
    theme_id: 'clinical_emerald',
    name: 'Clinical Emerald & Trust Cyan (Default)',
    description: 'Clean medical authority, sterile hygiene & high patient trust',
    primary: '#059669',
    primary_hover: '#047857',
    primary_glow: 'rgba(5, 150, 105, 0.35)',
    secondary: '#06b6d4',
    accent: '#14b8a6',
    badge_bg: 'rgba(5, 150, 105, 0.12)',
    badge_text: '#10b981',
    header_gradient: 'from-emerald-500/15 via-teal-500/10 to-cyan-500/15'
  },
  {
    theme_id: 'royal_indigo',
    name: 'Modern Royal Indigo & Cyan',
    description: 'Hospital grade, institutional clinical tech & digital teleconsultation',
    primary: '#4f46e5',
    primary_hover: '#4338ca',
    primary_glow: 'rgba(79, 70, 229, 0.35)',
    secondary: '#0ea5e9',
    accent: '#6366f1',
    badge_bg: 'rgba(79, 70, 229, 0.12)',
    badge_text: '#6366f1',
    header_gradient: 'from-indigo-500/15 via-blue-500/10 to-sky-500/15'
  },
  {
    theme_id: 'healing_teal',
    name: 'Healing Teal & Mint Jade',
    description: 'Natural wellness, preventive healthcare & clean diagnostics',
    primary: '#0d9488',
    primary_hover: '#0f766e',
    primary_glow: 'rgba(13, 148, 136, 0.35)',
    secondary: '#10b981',
    accent: '#2dd4bf',
    badge_bg: 'rgba(13, 148, 136, 0.12)',
    badge_text: '#14b8a6',
    header_gradient: 'from-teal-500/15 via-emerald-500/10 to-green-500/15'
  },
  {
    theme_id: 'warm_rose',
    name: 'Warm Coral & Maternal Rose',
    description: 'Pediatrics, mother & child healthcare, warm compassionate care',
    primary: '#e11d48',
    primary_hover: '#be123c',
    primary_glow: 'rgba(225, 29, 72, 0.35)',
    secondary: '#f97316',
    accent: '#fb7185',
    badge_bg: 'rgba(225, 29, 72, 0.12)',
    badge_text: '#f43f5e',
    header_gradient: 'from-rose-500/15 via-pink-500/10 to-orange-500/15'
  }
]

const VALID_CARE_SECTIONS = new Set(['doctors', 'appointments', 'pharmacies', 'theme', 'issues'])

export default function CareManageAdmin() {
  const { section } = useParams()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const qParam = searchParams.get('q') || ''
  const aptIdParam = searchParams.get('id') || ''
  const activeTab = VALID_CARE_SECTIONS.has(section) ? section : 'doctors'
  const setActiveTab = (tabId) => {
    navigate(`/admin/care/${tabId}`)
  }
  const { addressDetails, nearestCity } = useLocationStore()
  const activeCityName = addressDetails?.city || nearestCity?.name || 'Aurangabad'
  
  // Theme state
  const { themeConfig, updateThemeConfig, fetchThemeConfig } = useCareStore()
  const [customTheme, setCustomTheme] = useState(themeConfig)
  const [isSavingTheme, setIsSavingTheme] = useState(false)

  // Data lists
  const [doctors, setDoctors] = useState([])
  const [pharmacies, setPharmacies] = useState([])
  const [appointments, setAppointments] = useState([])
  const [isLoadingData, setIsLoadingData] = useState(false)
  const [doctorFilter, setDoctorFilter] = useState('all') // 'all' | 'pending' | 'verified'
  const [doctorSearch, setDoctorSearch] = useState('')
  const [previewCertificateDoc, setPreviewCertificateDoc] = useState(null)
  const [verificationNotesMap, setVerificationNotesMap] = useState({})
  const [isUploadingAdminCert, setIsUploadingAdminCert] = useState(false)
  const [selectedAppointment, setSelectedAppointment] = useState(null)
  const [appointmentFilter, setAppointmentFilter] = useState('all')
  const [appointmentSearch, setAppointmentSearch] = useState('')
  const [isUpdatingAptStatus, setIsUpdatingAptStatus] = useState(false)
  const [recordingPlaybackUrl, setRecordingPlaybackUrl] = useState(null)
  const [loadingRecordingUrl, setLoadingRecordingUrl] = useState(false)
  const [deletingRecording, setDeletingRecording] = useState(false)
  const [storageUsage, setStorageUsage] = useState(null)

  // Care Support Issues state
  const [careIssues, setCareIssues] = useState([])
  const [issueFilter, setIssueFilter] = useState('all')
  const [issueSearch, setIssueSearch] = useState('')
  const [selectedIssue, setSelectedIssue] = useState(null)
  const [issueMessages, setIssueMessages] = useState([])
  const [loadingIssueMessages, setLoadingIssueMessages] = useState(false)
  const [adminReplyText, setAdminReplyText] = useState('')
  const [sendingIssueReply, setSendingIssueReply] = useState(false)

  // Edit Existing Doctor Modal State (Admin can edit locked credentials & operational details)
  const [editingDoctor, setEditingDoctor] = useState(null)
  const [isSavingEditDoctor, setIsSavingEditDoctor] = useState(false)
  const [isUploadingEditCert, setIsUploadingEditCert] = useState(false)

  // Add Doctor Modal State
  const [isAddDoctorModalOpen, setIsAddDoctorModalOpen] = useState(false)
  const [isSubmittingDoctor, setIsSubmittingDoctor] = useState(false)
  const [newDoctor, setNewDoctor] = useState({
    full_name: '',
    specialty_slug: 'general-physician',
    qualification: 'MBBS, MD',
    experience_years: 5,
    council_registration_number: '',
    council_state: 'Bihar',
    hpr_id: '',
    council_certificate_url: '',
    clinic_name: '',
    clinic_address: '',
    city: activeCityName,
    phone: '',
    email: '',
    consultation_fee: 500,
    teleconsult_fee: 450,
    avatar_url: '',
    is_verified: true,
    is_online: true
  })

  useEffect(() => {
    fetchThemeConfig()
    loadAdminData()
  }, [])

  useEffect(() => {
    if (themeConfig) {
      setCustomTheme(themeConfig)
    }
  }, [themeConfig])

  useEffect(() => {
    if (qParam) {
      if (activeTab === 'doctors') setDoctorSearch(qParam)
      if (activeTab === 'appointments') setAppointmentSearch(qParam)
    }
  }, [qParam, activeTab])

  useEffect(() => {
    if (aptIdParam && appointments.length > 0) {
      const found = appointments.find((a) => a.id === aptIdParam)
      if (found) setSelectedAppointment(found)
    }
  }, [aptIdParam, appointments])

  const loadAdminData = async () => {
    setIsLoadingData(true)
    try {
      const [docsRes, pharmsRes, apptsRes, issuesRes, usage] = await Promise.all([
        supabase.from('care_doctors').select('*').order('created_at', { ascending: false }),
        supabase.from('care_pharmacies').select('*').order('created_at', { ascending: false }),
        supabase.from('care_appointments').select('*, care_doctors(*), care_prescriptions(*)').order('created_at', { ascending: false }).limit(50),
        supabase
          .from('support_tickets')
          .select('*, users(full_name, email, phone, avatar_url)')
          .or('care_appointment_id.not.is.null,subject.ilike.Care Consultation%')
          .order('created_at', { ascending: false })
          .limit(100),
        fetchPrimaryStorageUsage()
      ])

      setDoctors(docsRes.data || [])
      setPharmacies(pharmsRes.data || [])
      setAppointments(apptsRes.data || [])
      setCareIssues(issuesRes.data || [])
      setStorageUsage(usage)
    } catch (err) {
      console.error('[AdminCare] Error loading data:', err)
    } finally {
      setIsLoadingData(false)
    }
  }

  const handleSelectPreset = (preset) => {
    setCustomTheme(preset)
  }

  const handleSaveTheme = async () => {
    setIsSavingTheme(true)
    try {
      await updateThemeConfig(customTheme)
    } finally {
      setIsSavingTheme(false)
    }
  }

  const toggleDoctorVerification = async (doc) => {
    const nextStatus = !doc.is_verified
    const note = (verificationNotesMap[doc.id] ?? doc.verification_notes ?? '').trim() || null
    const verifiedAt = nextStatus ? new Date().toISOString() : null
    try {
      const { error } = await supabase
        .from('care_doctors')
        .update({
          is_verified: nextStatus,
          verified_at: verifiedAt,
          verification_notes: note
        })
        .eq('id', doc.id)

      if (error) throw error
      setDoctors((prev) =>
        prev.map((d) =>
          d.id === doc.id
            ? { ...d, is_verified: nextStatus, verified_at: verifiedAt, verification_notes: note }
            : d
        )
      )
      if (previewCertificateDoc?.id === doc.id) {
        setPreviewCertificateDoc((prev) =>
          prev ? { ...prev, is_verified: nextStatus, verified_at: verifiedAt, verification_notes: note } : prev
        )
      }
      toast.success(nextStatus ? 'Doctor verified & approved for app!' : 'Doctor verification revoked')
    } catch (err) {
      toast.error('Failed to update doctor verification')
    }
  }

  const handleCopyRegNumber = async (regNo) => {
    if (!regNo) return
    try {
      await navigator.clipboard?.writeText(String(regNo))
      toast.success(`Reg No ${regNo} copied`)
    } catch {
      toast.error('Could not copy automatically')
    }
  }

  const handleOpenNmcVerify = async (doc) => {
    const { nmcUrl } = getCouncilVerificationLinks(doc.council_state)
    const regNo = doc.council_registration_number || doc.registration_number
    if (regNo) {
      try {
        await navigator.clipboard?.writeText(String(regNo))
        toast.success(`Reg No "${regNo}" copied — paste it on NMC IMR search`)
      } catch {
        // Clipboard permission unavailable; still open NMC portal
      }
    }
    window.open(nmcUrl, '_blank', 'noopener,noreferrer')
  }

  const pendingDoctorsCount = doctors.filter((d) => !d.is_verified).length
  const filteredDoctors = doctors.filter((doc) => {
    if (doctorFilter === 'pending' && doc.is_verified) return false
    if (doctorFilter === 'verified' && !doc.is_verified) return false
    if (!doctorSearch.trim()) return true
    const q = doctorSearch.trim().toLowerCase()
    return (
      doc.full_name?.toLowerCase().includes(q) ||
      doc.council_registration_number?.toLowerCase().includes(q) ||
      doc.council_state?.toLowerCase().includes(q) ||
      doc.hpr_id?.toLowerCase().includes(q) ||
      doc.city?.toLowerCase().includes(q) ||
      doc.clinic_name?.toLowerCase().includes(q)
    )
  })

  const togglePharmacyVerification = async (pharmacyId, currentStatus) => {
    try {
      const { error } = await supabase
        .from('care_pharmacies')
        .update({ is_verified: !currentStatus })
        .eq('id', pharmacyId)

      if (error) throw error
      setPharmacies(pharmacies.map(p => p.id === pharmacyId ? { ...p, is_verified: !currentStatus } : p))
      toast.success(!currentStatus ? 'Pharmacy verified & active for medicine orders!' : 'Pharmacy unverified')
    } catch (err) {
      toast.error('Failed to update pharmacy verification')
    }
  }

  const handleUpdateAppointmentStatus = async (aptId, newStatus) => {
    setIsUpdatingAptStatus(true)
    try {
      const { error } = await supabase
        .from('care_appointments')
        .update({ status: newStatus })
        .eq('id', aptId)

      if (error) throw error
      setAppointments((prev) =>
        prev.map((a) => (a.id === aptId ? { ...a, status: newStatus } : a))
      )
      setSelectedAppointment((prev) =>
        prev && prev.id === aptId ? { ...prev, status: newStatus } : prev
      )
      toast.success(`Appointment marked as ${newStatus.replace(/_/g, ' ')}`)
    } catch (err) {
      toast.error('Failed to update appointment status')
    } finally {
      setIsUpdatingAptStatus(false)
    }
  }

  const filteredAppointments = appointments.filter((apt) => {
    if (appointmentFilter === 'recorded') {
      if (!apt.recording_path) return false
    } else if (appointmentFilter !== 'all' && apt.status !== appointmentFilter) {
      return false
    }
    if (!appointmentSearch.trim()) return true
    const q = appointmentSearch.trim().toLowerCase()
    return (
      apt.patient_name?.toLowerCase().includes(q) ||
      apt.patient_phone?.toLowerCase().includes(q) ||
      apt.appointment_number?.toLowerCase().includes(q) ||
      String(apt.token_number || '').includes(q) ||
      apt.care_doctors?.full_name?.toLowerCase().includes(q)
    )
  })

  const openCareIssuesCount = careIssues.filter((t) => !['resolved', 'closed'].includes(t.status)).length
  const filteredCareIssues = careIssues.filter((t) => {
    if (issueFilter === 'open' && t.status !== 'open') return false
    if (issueFilter === 'in_progress' && t.status !== 'in_progress') return false
    if (issueFilter === 'resolved' && !['resolved', 'closed'].includes(t.status)) return false
    if (!issueSearch.trim()) return true
    const q = issueSearch.trim().toLowerCase()
    return (
      t.subject?.toLowerCase().includes(q) ||
      t.message?.toLowerCase().includes(q) ||
      t.issue_category?.toLowerCase().includes(q) ||
      t.patient_name?.toLowerCase().includes(q) ||
      t.patient_phone?.toLowerCase().includes(q) ||
      t.users?.full_name?.toLowerCase().includes(q) ||
      t.users?.email?.toLowerCase().includes(q) ||
      t.id?.toLowerCase().includes(q)
    )
  })

  const openIssueThread = async (ticket) => {
    setSelectedIssue(ticket)
    setLoadingIssueMessages(true)
    try {
      if (ticket.status === 'open') {
        await supabase.from('support_tickets').update({ status: 'in_progress' }).eq('id', ticket.id)
        setCareIssues((prev) => prev.map((t) => (t.id === ticket.id ? { ...t, status: 'in_progress' } : t)))
        setSelectedIssue((prev) => (prev && prev.id === ticket.id ? { ...prev, status: 'in_progress' } : prev))
      }

      const { data, error } = await supabase
        .from('support_ticket_messages')
        .select('*')
        .eq('ticket_id', ticket.id)
        .order('created_at', { ascending: true })

      if (error) throw error
      setIssueMessages(data || [])
    } catch (err) {
      console.error('[AdminCare] Failed loading issue messages:', err)
      toast.error('Could not load issue messages')
    } finally {
      setLoadingIssueMessages(false)
    }
  }

  const handleUpdateIssueStatus = async (ticketId, newStatus) => {
    try {
      const { error } = await supabase
        .from('support_tickets')
        .update({ status: newStatus })
        .eq('id', ticketId)

      if (error) throw error

      await supabase.from('support_ticket_messages').insert({
        ticket_id: ticketId,
        sender_role: 'system',
        message: `Ticket marked as ${newStatus.toUpperCase()} by Care Admin.`
      })

      setCareIssues((prev) => prev.map((t) => (t.id === ticketId ? { ...t, status: newStatus } : t)))
      setSelectedIssue((prev) => (prev && prev.id === ticketId ? { ...prev, status: newStatus } : prev))
      setIssueMessages((prev) => [
        ...prev,
        { id: `sys-${Date.now()}`, sender_role: 'system', message: `Ticket marked as ${newStatus.toUpperCase()} by Care Admin.`, created_at: new Date().toISOString() }
      ])
      toast.success(`Issue status updated to ${newStatus.replace('_', ' ')}`)
    } catch (err) {
      toast.error(err?.message || 'Failed to update issue status')
    }
  }

  const handleSendIssueReply = async (e) => {
    e.preventDefault()
    if (!adminReplyText.trim() || !selectedIssue) return
    setSendingIssueReply(true)
    const msgText = adminReplyText.trim()
    setAdminReplyText('')
    try {
      const { data: authData } = await supabase.auth.getUser()
      const { data: inserted, error } = await supabase
        .from('support_ticket_messages')
        .insert({
          ticket_id: selectedIssue.id,
          sender_id: authData?.user?.id || null,
          sender_role: 'agent',
          message: msgText
        })
        .select()
        .single()

      if (error) throw error
      setIssueMessages((prev) => [...prev, inserted])

      if (selectedIssue.status === 'open') {
        await handleUpdateIssueStatus(selectedIssue.id, 'in_progress')
      }
      toast.success('Reply sent to patient')
    } catch (err) {
      setAdminReplyText(msgText)
      toast.error(err?.message || 'Failed to send reply')
    } finally {
      setSendingIssueReply(false)
    }
  }

  const handleDeleteIssue = async (ticketId) => {
    if (!window.confirm('Delete this patient issue ticket permanently?')) return
    try {
      const { error } = await supabase.from('support_tickets').delete().eq('id', ticketId)
      if (error) throw error
      setCareIssues((prev) => prev.filter((t) => t.id !== ticketId))
      if (selectedIssue?.id === ticketId) setSelectedIssue(null)
      toast.success('Support ticket deleted')
    } catch (err) {
      toast.error(err?.message || 'Failed to delete ticket')
    }
  }

  const getAppointmentForTicket = (ticket) => {
    if (!ticket) return null
    if (ticket.care_appointment_id) {
      const match = appointments.find((a) => a.id === ticket.care_appointment_id)
      if (match) return match
    }
    const refMatch = String(ticket.subject || ticket.message || '').match(/CARE-[A-Z0-9-]+/i)
    if (refMatch) {
      return appointments.find((a) => String(a.appointment_number || '').toUpperCase() === refMatch[0].toUpperCase()) || null
    }
    return null
  }

  useEffect(() => {
    setRecordingPlaybackUrl(null)
  }, [selectedAppointment?.id])

  const handleLoadRecordingUrl = async (aptObj) => {
    setLoadingRecordingUrl(true)
    try {
      const signedUrl = await getRecordingPlaybackUrl(aptObj)
      setRecordingPlaybackUrl(signedUrl)
    } catch (err) {
      toast.error(err.message || 'Failed to load audio recording')
    } finally {
      setLoadingRecordingUrl(false)
    }
  }

  const handleDeleteRecording = async (aptObj) => {
    setDeletingRecording(true)
    try {
      await deleteStoredRecording(aptObj)
      setRecordingPlaybackUrl(null)
      setAppointments((prev) =>
        prev.map((a) =>
          a.id === aptObj.id
            ? { ...a, recording_path: null, recording_duration_sec: 0, recording_size_bytes: 0, recorded_at: null }
            : a
        )
      )
      setSelectedAppointment((prev) =>
        prev && prev.id === aptObj.id
          ? { ...prev, recording_path: null, recording_duration_sec: 0, recording_size_bytes: 0, recorded_at: null }
          : prev
      )
      fetchPrimaryStorageUsage().then(setStorageUsage)
      toast.success('Recording removed from storage')
    } catch (err) {
      toast.error(err.message || 'Failed to delete recording')
    } finally {
      setDeletingRecording(false)
    }
  }

  const handleAddDoctor = async (e) => {
    e.preventDefault()
    if (!newDoctor.full_name.trim()) {
      toast.error('Doctor full name is required')
      return
    }
    if (!newDoctor.clinic_name.trim()) {
      toast.error('Clinic or hospital name is required')
      return
    }

    setIsSubmittingDoctor(true)
    try {
      const payload = {
        ...newDoctor,
        full_name: newDoctor.full_name.startsWith('Dr.') ? newDoctor.full_name : `Dr. ${newDoctor.full_name}`,
        experience_years: parseInt(newDoctor.experience_years, 10) || 5,
        consultation_fee: parseInt(newDoctor.consultation_fee, 10) || 500,
        teleconsult_fee: parseInt(newDoctor.teleconsult_fee, 10) || 450,
        rating: 4.9,
        total_patients_consulted: 0,
        available_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        timing_slots: { morning: '10:00 AM - 01:00 PM', evening: '05:00 PM - 08:30 PM' },
        created_at: new Date().toISOString()
      }

      const { data, error } = await supabase.from('care_doctors').insert([payload]).select().single()
      if (error) throw error

      toast.success(`${payload.full_name} onboarded successfully!`)
      setIsAddDoctorModalOpen(false)
      setNewDoctor({
        full_name: '',
        specialty_slug: 'general-physician',
        qualification: 'MBBS, MD',
        experience_years: 5,
        council_registration_number: '',
        council_state: 'Bihar',
        hpr_id: '',
        council_certificate_url: '',
        clinic_name: '',
        clinic_address: '',
        city: activeCityName,
        phone: '',
        email: '',
        consultation_fee: 500,
        teleconsult_fee: 450,
        avatar_url: '',
        is_verified: true,
        is_online: true
      })
      loadAdminData()
    } catch (err) {
      console.error('Error adding doctor:', err)
      toast.error('Failed to add doctor: ' + (err.message || 'Error'))
    } finally {
      setIsSubmittingDoctor(false)
    }
  }

  const openEditDoctorModal = (doc) => {
    setEditingDoctor({
      id: doc.id,
      full_name: doc.full_name || '',
      qualification: doc.qualification || 'MBBS',
      specialty_slug: doc.specialty_slug || 'general-physician',
      experience_years: doc.experience_years ?? 0,
      council_registration_number: doc.council_registration_number || doc.registration_number || '',
      council_state: doc.council_state || 'Bihar',
      hpr_id: doc.hpr_id || '',
      council_certificate_url: doc.council_certificate_url || '',
      clinic_name: doc.clinic_name || '',
      clinic_address: doc.clinic_address || '',
      city: doc.city || activeCityName,
      phone: doc.phone || '',
      email: doc.email || '',
      consultation_fee: doc.consultation_fee ?? 500,
      teleconsult_fee: doc.teleconsult_fee ?? doc.consultation_fee ?? 450,
      bio: doc.bio || '',
      verification_notes: doc.verification_notes || '',
      is_verified: Boolean(doc.is_verified),
      verified_at: doc.verified_at || null,
      reception_desk_plan_id: doc.reception_desk_plan_id || null,
      reception_desk_expires_at: doc.reception_desk_expires_at || '',
      original_reception_expires_at: doc.reception_desk_expires_at || '',
      show_reception_contact: Boolean(doc.show_reception_contact)
    })
  }

  const handleSaveEditedDoctor = async (e) => {
    e.preventDefault()
    if (!editingDoctor?.id) return
    if (!editingDoctor.full_name.trim()) {
      toast.error('Doctor full name is required')
      return
    }
    setIsSavingEditDoctor(true)
    try {
      const nextVerified = Boolean(editingDoctor.is_verified)
      const nextVerifiedAt = nextVerified
        ? (editingDoctor.verified_at || new Date().toISOString())
        : null

      const payload = {
        full_name: editingDoctor.full_name.trim(),
        qualification: editingDoctor.qualification.trim() || 'MBBS',
        specialty_slug: editingDoctor.specialty_slug || 'general-physician',
        experience_years: Math.max(0, parseInt(editingDoctor.experience_years, 10) || 0),
        council_registration_number: editingDoctor.council_registration_number.trim() || null,
        council_state: editingDoctor.council_state || 'Bihar',
        hpr_id: editingDoctor.hpr_id.trim() || null,
        council_certificate_url: editingDoctor.council_certificate_url.trim() || null,
        clinic_name: editingDoctor.clinic_name.trim() || 'OPD Clinic',
        clinic_address: editingDoctor.clinic_address.trim() || null,
        city: editingDoctor.city.trim() || activeCityName,
        phone: editingDoctor.phone.trim() || null,
        email: editingDoctor.email.trim() || null,
        consultation_fee: Math.max(0, parseInt(editingDoctor.consultation_fee, 10) || 0),
        teleconsult_fee: Math.max(0, parseInt(editingDoctor.teleconsult_fee, 10) || 0),
        bio: editingDoctor.bio.trim() || null,
        verification_notes: editingDoctor.verification_notes.trim() || null,
        is_verified: nextVerified,
        verified_at: nextVerifiedAt,
        reception_desk_plan_id: editingDoctor.reception_desk_expires_at
          ? (editingDoctor.reception_desk_plan_id || 'admin_grant')
          : null,
        reception_desk_expires_at: editingDoctor.reception_desk_expires_at
          ? new Date(editingDoctor.reception_desk_expires_at).toISOString()
          : null,
        show_reception_contact: Boolean(
          editingDoctor.show_reception_contact &&
          editingDoctor.reception_desk_expires_at &&
          new Date(editingDoctor.reception_desk_expires_at).getTime() > Date.now()
        )
      }

      const { data, error } = await supabase
        .from('care_doctors')
        .update(payload)
        .eq('id', editingDoctor.id)
        .select()
        .single()

      if (error) throw error

      // Audit manual admin grant/extension in care_doctor_subscriptions ledger
      const prevExpMs = editingDoctor.original_reception_expires_at
        ? new Date(editingDoctor.original_reception_expires_at).getTime()
        : 0
      const nextExpMs = payload.reception_desk_expires_at
        ? new Date(payload.reception_desk_expires_at).getTime()
        : 0
      if (nextExpMs > Math.max(Date.now(), prevExpMs)) {
        const addedDays = Math.max(1, Math.round((nextExpMs - Math.max(Date.now(), prevExpMs)) / 86400000))
        await supabase.from('care_doctor_subscriptions').insert([{
          doctor_id: editingDoctor.id,
          plan_id: payload.reception_desk_plan_id || 'admin_grant',
          plan_name: `Admin Grant (+${addedDays}d)`,
          duration_days: addedDays,
          amount: 0,
          gateway: 'admin_grant',
          payment_id: `ADM-${Date.now().toString(36).toUpperCase()}`,
          payment_status: 'paid',
          starts_at: new Date().toISOString(),
          expires_at: payload.reception_desk_expires_at,
          paid_at: new Date().toISOString()
        }])
      }

      setDoctors((prev) => prev.map((d) => (d.id === editingDoctor.id ? { ...d, ...data } : d)))
      toast.success(`Updated ${payload.full_name} successfully`)
      setEditingDoctor(null)
    } catch (err) {
      console.error('Error updating doctor:', err)
      toast.error(err?.message || 'Failed to update doctor')
    } finally {
      setIsSavingEditDoctor(false)
    }
  }

  const sectionMeta = {
    doctors: {
      title: 'Care Doctors & Council Verification',
      desc: 'Review uploaded registration certificates, verify credentials on NMC IMR / State Councils, and approve practitioners.'
    },
    appointments: {
      title: 'Care Appointments & Token Stream',
      desc: 'Inspect patient bookings, video teleconsult rooms, uploaded reports, digital Rx, and live consultation status.'
    },
    pharmacies: {
      title: 'Care Pharmacies & Chemist Licenses',
      desc: 'Verify Form 20/21 drug licenses, registered pharmacists, and serviceable pincodes for OzoCare medicine delivery.'
    },
    theme: {
      title: 'Care Theme & CSS Engine',
      desc: 'Customize OzoCare theme colors and global CSS tokens across all patient and clinical care screens.'
    },
    issues: {
      title: 'Care Patient Issues & Support Desk',
      desc: 'Review consultation complaints, doctor no-show reports, prescription queries, and reply to patients directly.'
    }
  }[activeTab]

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 text-left max-w-7xl mx-auto font-sans">
      
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-cyan-500/10 border border-emerald-500/20 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-display font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full">
              OzoCare Healthcare Control Tower
            </span>
            <span className="text-xs font-sans font-bold text-gray-400">Database & Live Engine</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-black text-gray-900 dark:text-white mt-2 tracking-tight">
            {sectionMeta.title}
          </h1>
          <p className="text-sm sm:text-base font-sans text-gray-500 dark:text-gray-400 mt-1 max-w-2xl">
            {sectionMeta.desc}
          </p>
        </div>

        <button
          onClick={loadAdminData}
          className="p-3 bg-white dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 rounded-2xl border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-200 shadow-sm transition-all flex items-center gap-2 text-xs font-bold shrink-0"
        >
          <RefreshCw size={16} className={isLoadingData ? 'animate-spin' : ''} />
          <span>Refresh Data</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 p-1.5 bg-gray-100 dark:bg-white/5 rounded-2xl border border-gray-200 dark:border-white/10 w-fit flex-wrap">
        <button
          onClick={() => setActiveTab('theme')}
          className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 ${
            activeTab === 'theme'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
              : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Palette size={16} />
          <span>Theme & CSS Variables</span>
        </button>

        <button
          onClick={() => setActiveTab('doctors')}
          className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 ${
            activeTab === 'doctors'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
              : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Stethoscope size={16} />
          <span>Doctors ({doctors.length})</span>
          {pendingDoctorsCount > 0 && (
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
              activeTab === 'doctors'
                ? 'bg-amber-300 text-amber-950'
                : 'bg-amber-500/20 text-amber-500'
            }`}>
              {pendingDoctorsCount} Pending
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('pharmacies')}
          className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 ${
            activeTab === 'pharmacies'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
              : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Pill size={16} />
          <span>Pharmacies ({pharmacies.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('appointments')}
          className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 ${
            activeTab === 'appointments'
              ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
              : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Calendar size={16} />
          <span>Appointments ({appointments.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('issues')}
          className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-all flex items-center gap-2 ${
            activeTab === 'issues'
              ? 'bg-rose-600 text-white shadow-md shadow-rose-600/30'
              : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'
          }`}
        >
          <Headphones size={16} />
          <span>Issues &amp; Support ({careIssues.length})</span>
          {openCareIssuesCount > 0 && (
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
              activeTab === 'issues'
                ? 'bg-white text-rose-600'
                : 'bg-rose-500/20 text-rose-500'
            }`}>
              {openCareIssuesCount} Open
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: DYNAMIC THEME ENGINE */}
      {activeTab === 'theme' && (
        <div className="space-y-6">
          <div className="bg-white/90 dark:bg-[#1a1a1a]/90 backdrop-blur-md border border-gray-200 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-sm">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-6 border-b border-gray-100 dark:border-white/10">
              <div>
                <h3 className="text-xl font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-emerald-500" />
                  <span>OzoCare Dynamic Theme & Color Presets</span>
                </h3>
                <p className="text-xs sm:text-sm text-gray-400 mt-1">
                  Changes save to Supabase <code className="font-mono text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded">app_settings</code> and take effect immediately across all OzoCare screens.
                </p>
              </div>

              <button
                onClick={handleSaveTheme}
                disabled={isSavingTheme}
                className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-2xl text-sm font-black tracking-wide shadow-lg shadow-emerald-600/25 transition-all flex items-center gap-2 active:scale-95 shrink-0"
              >
                <Save size={16} />
                <span>{isSavingTheme ? 'Saving to Database...' : 'Save & Deploy Theme Globally'}</span>
              </button>
            </div>

            {/* Presets Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-6">
              {THEME_PRESETS.map((preset) => {
                const isSelected = customTheme?.theme_id === preset.theme_id
                return (
                  <div
                    key={preset.theme_id}
                    onClick={() => handleSelectPreset(preset)}
                    className={`p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-500/5 ring-2 ring-emerald-500/30 shadow-md'
                        : 'border-gray-200 dark:border-white/10 hover:border-gray-300 dark:hover:border-white/20'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-base font-black text-gray-900 dark:text-white flex items-center gap-2">
                          <span>{preset.name}</span>
                          {isSelected && <Check size={16} className="text-emerald-500" />}
                        </h4>
                      </div>
                      <p className="text-xs text-gray-400 mb-4">{preset.description}</p>
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-gray-100 dark:border-white/5">
                      <div className="w-8 h-8 rounded-xl shadow-xs" style={{ backgroundColor: preset.primary }} title="Primary Color" />
                      <div className="w-8 h-8 rounded-xl shadow-xs" style={{ backgroundColor: preset.secondary }} title="Secondary Color" />
                      <div className="w-8 h-8 rounded-xl shadow-xs" style={{ backgroundColor: preset.accent }} title="Accent Color" />
                      <span className="text-[11px] font-mono text-gray-400 ml-auto font-bold">{preset.primary}</span>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Live Custom Color Hex Editor */}
            <div className="pt-6 border-t border-gray-100 dark:border-white/10 space-y-4">
              <h4 className="text-sm font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
                Custom Color & Hex Variables Override
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                    Primary Brand Color (Buttons & Hero)
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={customTheme?.primary || '#059669'}
                      onChange={(e) => setCustomTheme({
                        ...customTheme,
                        theme_id: 'custom',
                        primary: e.target.value,
                        primary_hover: e.target.value,
                        primary_glow: `${e.target.value}55`
                      })}
                      className="w-12 h-12 rounded-xl cursor-pointer border border-gray-200 dark:border-white/10 bg-transparent"
                    />
                    <input
                      type="text"
                      value={customTheme?.primary || '#059669'}
                      onChange={(e) => setCustomTheme({ ...customTheme, primary: e.target.value })}
                      className="flex-1 bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-xs font-mono font-bold text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                    Secondary Accent Color (Badges)
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={customTheme?.secondary || '#06b6d4'}
                      onChange={(e) => setCustomTheme({ ...customTheme, theme_id: 'custom', secondary: e.target.value })}
                      className="w-12 h-12 rounded-xl cursor-pointer border border-gray-200 dark:border-white/10 bg-transparent"
                    />
                    <input
                      type="text"
                      value={customTheme?.secondary || '#06b6d4'}
                      onChange={(e) => setCustomTheme({ ...customTheme, secondary: e.target.value })}
                      className="flex-1 bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-xs font-mono font-bold text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                    Tertiary Accent Color
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={customTheme?.accent || '#14b8a6'}
                      onChange={(e) => setCustomTheme({ ...customTheme, theme_id: 'custom', accent: e.target.value })}
                      className="w-12 h-12 rounded-xl cursor-pointer border border-gray-200 dark:border-white/10 bg-transparent"
                    />
                    <input
                      type="text"
                      value={customTheme?.accent || '#14b8a6'}
                      onChange={(e) => setCustomTheme({ ...customTheme, accent: e.target.value })}
                      className="flex-1 bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-4 py-3 text-xs font-mono font-bold text-gray-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              {/* Live Preview Card */}
              <div className="p-5 rounded-2xl bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 mt-4">
                <span className="text-[10px] font-black uppercase text-gray-400 block mb-3">Live Button & Pill Preview:</span>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    style={{ backgroundColor: customTheme?.primary || '#059669', color: '#ffffff' }}
                    className="px-5 py-2.5 rounded-xl font-bold text-xs shadow-md transition-all"
                  >
                    Book Clinic Slot
                  </button>
                  <span
                    style={{ backgroundColor: customTheme?.badge_bg || 'rgba(5, 150, 105, 0.12)', color: customTheme?.primary || '#059669' }}
                    className="px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider"
                  >
                    NMC Verified Doctor
                  </span>
                  <span
                    style={{ color: customTheme?.secondary || '#06b6d4' }}
                    className="text-xs font-bold"
                  >
                    30-min Chemist Delivery
                  </span>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DOCTORS MANAGEMENT */}
      {activeTab === 'doctors' && (
        <div className="space-y-6">
          {/* Header Bar */}
          <div className="flex flex-col gap-4 p-5 rounded-3xl bg-white/80 dark:bg-[#1a1a1a]/80 border border-gray-200 dark:border-white/10 shadow-sm">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <Stethoscope className="w-5 h-5 text-emerald-500" />
                  <span>Medical Practitioners &amp; Council Verification ({doctors.length})</span>
                </h3>
                <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                  Click &quot;Verify on NMC IMR&quot; to copy the registration number &amp; open the official NMC registry in a new tab.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={NMC_IMR_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2.5 rounded-2xl bg-sky-500/10 hover:bg-sky-500/20 text-sky-600 dark:text-sky-400 border border-sky-500/20 font-bold text-xs flex items-center gap-1.5 transition-all"
                >
                  <ExternalLink size={14} />
                  <span>NMC IMR Registry</span>
                </a>
                <a
                  href={NMC_NMR_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2.5 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-bold text-xs flex items-center gap-1.5 transition-all"
                >
                  <ExternalLink size={14} />
                  <span>NMR Portal</span>
                </a>
                <a
                  href={ABDM_HPR_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3.5 py-2.5 rounded-2xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-500/20 font-bold text-xs flex items-center gap-1.5 transition-all"
                >
                  <ExternalLink size={14} />
                  <span>ABDM HPR</span>
                </a>
                <button
                  onClick={() => setIsAddDoctorModalOpen(true)}
                  className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-2 shadow-lg shadow-emerald-600/20 transition-all active:scale-95 cursor-pointer"
                >
                  <Plus size={16} />
                  <span>Add Verified Doctor</span>
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-gray-100 dark:border-white/5">
              <div className="flex flex-wrap items-center gap-2">
                {[
                  { id: 'all', label: `All (${doctors.length})` },
                  { id: 'pending', label: `Pending Review (${pendingDoctorsCount})` },
                  { id: 'verified', label: `Approved (${doctors.length - pendingDoctorsCount})` }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setDoctorFilter(f.id)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      doctorFilter === f.id
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative sm:w-72">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={doctorSearch}
                  onChange={(e) => setDoctorSearch(e.target.value)}
                  placeholder="Search name, reg no, council, city..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 text-xs font-semibold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </div>

          {filteredDoctors.length === 0 ? (
            <div className="bg-white/60 dark:bg-[#161e27]/60 border border-dashed border-gray-200 dark:border-white/10 rounded-3xl p-12 text-center space-y-3">
              <Stethoscope className="w-12 h-12 text-gray-400 mx-auto opacity-40" />
              <h4 className="text-base font-bold text-gray-800 dark:text-gray-200">
                {doctors.length === 0 ? 'No Doctors Listed Currently' : 'No Matching Doctors Found'}
              </h4>
              <p className="text-xs text-gray-400 max-w-sm mx-auto">
                {doctors.length === 0
                  ? 'Onboard genuine verified doctors to display on OzoCare.'
                  : 'Try changing the filter or search query.'}
              </p>
              {doctors.length === 0 && (
                <button
                  onClick={() => setIsAddDoctorModalOpen(true)}
                  className="mt-3 px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-bold text-xs"
                >
                  + Onboard First Doctor
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredDoctors.map((doc) => {
                const councilLinks = getCouncilVerificationLinks(doc.council_state)
                const regNo = doc.council_registration_number || doc.registration_number

                return (
                <div
                  key={doc.id}
                  className="bg-white/90 dark:bg-[#1a1a1a]/90 backdrop-blur-md border border-gray-200 dark:border-white/10 rounded-3xl p-6 shadow-sm flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-4">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={doc.avatar_url || 'https://images.unsplash.com/photo-1594824813627-2c9dd0a81177?auto=format&fit=crop&w=400&q=80'}
                          alt={doc.full_name}
                          className="w-14 h-14 rounded-2xl object-cover border border-emerald-500/30 shrink-0"
                        />
                        <div className="min-w-0">
                          <h4 className="text-base font-black text-gray-900 dark:text-white leading-tight truncate">
                            {doc.full_name}
                          </h4>
                          <p className="text-xs font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 truncate">
                            {doc.qualification}
                          </p>
                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <span className="text-[11px] font-mono text-gray-600 dark:text-gray-300 font-bold">
                              Reg: {regNo || 'N/A'}
                            </span>
                            {regNo && (
                              <button
                                type="button"
                                onClick={() => handleCopyRegNumber(regNo)}
                                className="text-gray-400 hover:text-emerald-500 p-0.5 cursor-pointer"
                                title="Copy Registration Number"
                              >
                                <Copy size={12} />
                              </button>
                            )}
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-600 dark:text-sky-400">
                              {doc.council_state || 'Bihar'} Council
                            </span>
                          </div>
                          {doc.hpr_id && (
                            <span className="text-[10px] font-mono text-purple-600 dark:text-purple-400 font-bold block mt-0.5">
                              HPR ID: {doc.hpr_id}
                            </span>
                          )}
                        </div>
                      </div>

                      <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full shrink-0 ${
                        doc.is_verified ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}>
                        {doc.is_verified ? 'Approved' : 'Pending'}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs text-gray-600 dark:text-gray-300 py-3 border-y border-gray-100 dark:border-white/5">
                      <div className="flex items-center gap-1.5">
                        <Building2 size={13} className="text-gray-400 shrink-0" />
                        <span className="font-medium truncate">{doc.clinic_name}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin size={13} className="text-gray-400 shrink-0" />
                        <span className="truncate">{doc.clinic_address}, {doc.city}</span>
                      </div>
                      <div className="flex items-center gap-1.5 font-mono text-gray-500">
                        <Phone size={13} className="text-gray-400 shrink-0" />
                        <span>{doc.phone}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs font-bold py-3">
                      <span className="text-gray-400">Clinic Fee: <strong className="text-gray-900 dark:text-white font-mono">₹{doc.consultation_fee}</strong></span>
                      <span className="text-gray-400">Patients: <strong className="text-emerald-500 font-mono">{doc.total_patients_consulted}</strong></span>
                    </div>

                    {/* Council Verification Links & Certificate Preview */}
                    <div className="p-3 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10 space-y-2">
                      <span className="text-[10px] font-black uppercase tracking-wider text-gray-400 block">
                        Official Council Verification
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenNmcVerify(doc)}
                          className="px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-xs cursor-pointer transition-colors"
                          title="Copies registration number & opens NMC Indian Medical Register"
                        >
                          <ExternalLink size={12} />
                          <span>Verify on NMC IMR</span>
                        </button>

                        {councilLinks.stateCouncilUrl && (
                          <a
                            href={councilLinks.stateCouncilUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-white/5 hover:bg-gray-100 dark:hover:bg-white/10 border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-200 text-[11px] font-bold flex items-center gap-1 transition-colors"
                          >
                            <ExternalLink size={11} />
                            <span>{doc.council_state || 'State'} Portal</span>
                          </a>
                        )}

                        {doc.council_certificate_url ? (
                          <button
                            type="button"
                            onClick={() => setPreviewCertificateDoc(doc)}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <Eye size={12} />
                            <span>View Certificate</span>
                          </button>
                        ) : (
                          <span className="px-2 py-1 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-bold">
                            No Certificate Uploaded
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-gray-100 dark:border-white/10">
                    <input
                      type="text"
                      placeholder="Verification note (optional, e.g. Verified on NMC IMR)"
                      value={verificationNotesMap[doc.id] ?? doc.verification_notes ?? ''}
                      onChange={(e) =>
                        setVerificationNotesMap((prev) => ({ ...prev, [doc.id]: e.target.value }))
                      }
                      className="w-full px-3 py-1.5 rounded-xl bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 text-[11px] font-medium text-gray-800 dark:text-gray-200 outline-none focus:border-emerald-500"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-gray-400">
                          {doc.verified_at
                            ? `Verified ${new Date(doc.verified_at).toLocaleDateString('en-IN')}`
                            : 'Verification Status'}
                        </span>
                        {hasActiveReceptionSubscription(doc) && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-600 dark:text-teal-300 border border-teal-500/25 text-[10px] font-black">
                            <Phone size={10} />
                            <span>Desk {getReceptionDaysRemaining(doc.reception_desk_expires_at)}d</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditDoctorModal(doc)}
                          className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/15 text-gray-800 dark:text-gray-200 text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <Pencil size={12} />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleDoctorVerification(doc)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                            doc.is_verified
                              ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-500'
                              : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm'
                          }`}
                        >
                          {doc.is_verified ? 'Revoke Approval' : 'Approve Doctor'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )})}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PHARMACIES MANAGEMENT */}
      {activeTab === 'pharmacies' && (
        pharmacies.length === 0 ? (
          <div className="bg-white/60 dark:bg-[#161e27]/60 border border-dashed border-gray-200 dark:border-white/10 rounded-3xl p-12 text-center space-y-3">
            <Pill className="w-12 h-12 text-gray-400 mx-auto opacity-40" />
            <h4 className="text-base font-bold text-gray-800 dark:text-gray-200">No Licensed Chemists Listed</h4>
            <p className="text-xs text-gray-400 max-w-sm mx-auto">
              Chemists will appear here once registered with Form 20/21 drug licenses.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {pharmacies.map((pharm) => (
            <div
              key={pharm.id}
              className="bg-white/90 dark:bg-[#1a1a1a]/90 backdrop-blur-md border border-gray-200 dark:border-white/10 rounded-3xl p-6 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <h4 className="text-lg font-black text-gray-900 dark:text-white">
                      {pharm.store_name}
                    </h4>
                    <p className="text-xs text-gray-400 mt-0.5 font-medium">
                      Owner: {pharm.owner_name} • Registered Pharmacist: {pharm.registered_pharmacist_name}
                    </p>
                  </div>

                  <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                    pharm.is_verified ? 'bg-emerald-500/10 text-emerald-500' : 'bg-amber-500/10 text-amber-500'
                  }`}>
                    {pharm.is_verified ? 'Licensed Active' : 'Under Review'}
                  </span>
                </div>

                <div className="p-3.5 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/5 space-y-1.5 text-xs mb-4">
                  <div className="flex justify-between font-mono font-bold">
                    <span className="text-gray-400">Drug License Form 20:</span>
                    <span className="text-emerald-600 dark:text-emerald-400">{pharm.drug_license_form_20}</span>
                  </div>
                  <div className="flex justify-between font-mono font-bold">
                    <span className="text-gray-400">Drug License Form 21:</span>
                    <span className="text-emerald-600 dark:text-emerald-400">{pharm.drug_license_form_21}</span>
                  </div>
                  <div className="flex justify-between font-mono text-[11px]">
                    <span className="text-gray-400">Pharmacist Reg:</span>
                    <span className="text-gray-700 dark:text-gray-300 font-bold">{pharm.pharmacist_reg_number}</span>
                  </div>
                  <div className="pt-1 text-gray-500 flex items-center gap-1">
                    <MapPin size={12} className="text-rose-500 shrink-0" />
                    <span className="truncate">{pharm.store_address}, {pharm.city}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-gray-100 dark:border-white/10 flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-gray-400">
                  {pharm.serviceable_pincodes?.length || 0} Pincodes Covered
                </span>
                <button
                  onClick={() => togglePharmacyVerification(pharm.id, pharm.is_verified)}
                  className={`px-4 py-1.5 rounded-xl text-xs font-black transition-all ${
                    pharm.is_verified
                      ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-500'
                      : 'bg-emerald-500 hover:bg-emerald-600 text-white shadow-sm'
                  }`}
                >
                  {pharm.is_verified ? 'Suspend License' : 'Verify & Activate'}
                </button>
              </div>
            </div>
          ))}
        </div>
        )
      )}

      {/* TAB 4: APPOINTMENTS STREAM */}
      {activeTab === 'appointments' && (
        <div className="bg-white/90 dark:bg-[#1a1a1a]/90 backdrop-blur-md border border-gray-200 dark:border-white/10 rounded-3xl p-6 shadow-sm space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-white/10">
            <div>
              <h3 className="text-lg font-black text-gray-900 dark:text-white">
                Recent Patient Bookings &amp; Tokens Stream ({filteredAppointments.length})
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Click any booking row to inspect patient, doctor, reports, Rx &amp; consultation audio.
              </p>
              {storageUsage && (
                <div className="mt-2 inline-flex flex-wrap items-center gap-2 px-3 py-1 rounded-xl bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10 text-[11px] font-semibold text-gray-600 dark:text-gray-300">
                  <span>
                    Primary Storage: <strong className="font-mono text-gray-900 dark:text-white">{(storageUsage.totalBytes / (1024 * 1024)).toFixed(1)} MB / {(storageUsage.limitBytes / (1024 * 1024)).toFixed(0)} MB</strong>
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                    storageUsage.isPrimaryFull
                      ? 'bg-sky-500/15 text-sky-600 dark:text-sky-300'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  }`}>
                    {storageUsage.isPrimaryFull ? 'Overflow Vault Active (kxc)' : 'Overflow Ready after 200 MB'}
                  </span>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'recorded', label: `Audio Recorded (${appointments.filter((a) => !!a.recording_path).length})` },
                  { id: 'booked', label: 'Booked' },
                  { id: 'in_consultation', label: 'In Consult' },
                  { id: 'completed', label: 'Completed' },
                  { id: 'cancelled', label: 'Cancelled' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setAppointmentFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      appointmentFilter === f.id
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={appointmentSearch}
                  onChange={(e) => setAppointmentSearch(e.target.value)}
                  placeholder="Search patient, doctor, token..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 text-xs font-semibold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {filteredAppointments.length === 0 ? (
              <p className="text-center py-10 text-gray-400 text-sm font-bold">
                {appointments.length === 0 ? 'No appointments recorded yet.' : 'No matching appointments found.'}
              </p>
            ) : (
              filteredAppointments.map((apt) => {
                const isTele = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'
                const fee = apt.fee_amount ?? apt.consultation_fee ?? 0
                return (
                <button
                  key={apt.id}
                  type="button"
                  onClick={() => setSelectedAppointment(apt)}
                  className="w-full text-left p-4 rounded-2xl bg-gray-50 dark:bg-white/5 hover:bg-emerald-50/60 dark:hover:bg-emerald-500/[0.06] border border-gray-100 dark:border-white/5 hover:border-emerald-500/35 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs transition-all cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono font-black flex items-center justify-center text-sm shrink-0">
                      #{apt.token_number || '1'}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-gray-900 dark:text-white text-sm group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                          {apt.patient_name}
                        </span>
                        <span className="text-[11px] font-mono text-gray-400">({apt.patient_phone})</span>
                        {apt.appointment_number && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-gray-500 dark:text-gray-400">
                            {apt.appointment_number}
                          </span>
                        )}
                        {apt.recording_path && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 inline-flex items-center gap-1">
                            <Mic size={10} /> Audio ({Math.floor((apt.recording_duration_sec || 0) / 60)}:{String((apt.recording_duration_sec || 0) % 60).padStart(2, '0')})
                          </span>
                        )}
                      </div>
                      <p className="text-gray-500 dark:text-gray-400 font-medium mt-0.5">
                        Consulting with: <strong className="text-gray-700 dark:text-gray-200">{apt.care_doctors?.full_name || 'Doctor'}</strong> •{' '}
                        <span>{isTele ? 'Video Teleconsult' : 'In-Clinic OPD'}</span>
                        {apt.appointment_date ? ` • ${apt.appointment_date}` : ''}
                        {(apt.time_slot || apt.slot_time) ? ` (${apt.time_slot || apt.slot_time})` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                    <span className="font-mono font-black text-sm text-gray-900 dark:text-white">₹{fee}</span>
                    <span className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                      apt.status === 'completed'
                        ? 'bg-emerald-500/10 text-emerald-500'
                        : apt.status === 'in_consultation'
                        ? 'bg-sky-500/15 text-sky-500'
                        : apt.status === 'cancelled'
                        ? 'bg-rose-500/15 text-rose-500'
                        : 'bg-amber-500/10 text-amber-500'
                    }`}>
                      {apt.status?.replace(/_/g, ' ')}
                    </span>
                    <ChevronRight size={16} className="text-gray-400 group-hover:text-emerald-500 group-hover:translate-x-0.5 transition-all" />
                  </div>
                </button>
              )})
            )}
          </div>
        </div>
      )}

      {/* TAB 5: CARE SUPPORT & PATIENT ISSUES */}
      {activeTab === 'issues' && (
        <div className="bg-white/90 dark:bg-[#1a1a1a]/90 backdrop-blur-md border border-gray-200 dark:border-white/10 rounded-3xl p-6 shadow-sm space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-gray-100 dark:border-white/10">
            <div>
              <h3 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                <Headphones size={18} className="text-rose-500" />
                <span>Care Consultation Issues &amp; Patient Tickets ({filteredCareIssues.length})</span>
              </h3>
              <p className="text-xs text-gray-400 mt-0.5">
                Every issue submitted from patient appointments appears here immediately. Click any ticket to reply &amp; resolve.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'all', label: `All (${careIssues.length})` },
                  { id: 'open', label: `Open (${careIssues.filter((t) => t.status === 'open').length})` },
                  { id: 'in_progress', label: `In Progress (${careIssues.filter((t) => t.status === 'in_progress').length})` },
                  { id: 'resolved', label: `Resolved (${careIssues.filter((t) => ['resolved', 'closed'].includes(t.status)).length})` }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setIssueFilter(f.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      issueFilter === f.id
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-white/10'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="relative sm:w-64">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={issueSearch}
                  onChange={(e) => setIssueSearch(e.target.value)}
                  placeholder="Search patient, ref, issue..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 text-xs font-semibold text-gray-900 dark:text-white outline-none focus:border-rose-500"
                />
              </div>
            </div>
          </div>

          {filteredCareIssues.length === 0 ? (
            <div className="text-center py-12 space-y-2">
              <CheckCircle2 size={36} className="mx-auto text-emerald-500 opacity-60" />
              <p className="text-sm font-bold text-gray-500 dark:text-gray-400">
                {careIssues.length === 0 ? 'No patient consultation issues reported yet.' : 'No matching tickets found.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCareIssues.map((ticket) => {
                const linkedApt = getAppointmentForTicket(ticket)
                const customerName = ticket.users?.full_name || ticket.patient_name || linkedApt?.patient_name || 'OzoCare Patient'
                const customerContact = ticket.patient_phone || linkedApt?.patient_phone || ticket.users?.phone || ticket.users?.email || ''

                return (
                  <div
                    key={ticket.id}
                    onClick={() => openIssueThread(ticket)}
                    className="p-4 sm:p-5 rounded-2xl bg-gray-50 dark:bg-white/5 hover:bg-rose-50/40 dark:hover:bg-rose-500/[0.04] border border-gray-200/70 dark:border-white/10 hover:border-rose-500/35 transition-all cursor-pointer space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-black text-gray-500 dark:text-gray-400">
                            #{String(ticket.id).slice(0, 8).toUpperCase()}
                          </span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            ticket.status === 'open'
                              ? 'bg-rose-500/15 text-rose-500 border border-rose-500/25'
                              : ticket.status === 'in_progress'
                              ? 'bg-amber-500/15 text-amber-500 border border-amber-500/25'
                              : 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/25'
                          }`}>
                            {String(ticket.status || 'open').replace(/_/g, ' ')}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/10 text-sky-600 dark:text-sky-300">
                            {ticket.priority || 'high'} priority
                          </span>
                        </div>
                        <h4 className="text-sm sm:text-base font-black text-gray-900 dark:text-white">
                          {ticket.issue_category || ticket.subject}
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">
                          Patient: <strong className="text-gray-800 dark:text-gray-200">{customerName}</strong>
                          {customerContact ? ` (${customerContact})` : ''} •{' '}
                          {new Date(ticket.created_at).toLocaleString('en-IN')}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                        {linkedApt && (
                          <button
                            type="button"
                            onClick={() => setSelectedAppointment(linkedApt)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-bold cursor-pointer transition-colors"
                          >
                            Token #{linkedApt.token_number || '1'} ({linkedApt.appointment_number})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openIssueThread(ticket)}
                          className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        >
                          <MessageCircle size={13} />
                          <span>Reply / Manage</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-gray-600 dark:text-gray-300 whitespace-pre-wrap line-clamp-3 bg-white dark:bg-black/25 p-3 rounded-xl border border-gray-200/70 dark:border-white/5">
                      {ticket.message}
                    </p>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL: ONBOARD VERIFIED DOCTOR */}
      {isAddDoctorModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white dark:bg-[#161e27] border border-gray-200 dark:border-white/10 rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl relative my-8 text-left animate-in fade-in zoom-in-95 duration-200">
            <button
              onClick={() => setIsAddDoctorModalOpen(false)}
              className="absolute top-5 right-5 p-2 rounded-xl bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-500 dark:text-gray-400 transition-colors"
            >
              <X size={18} />
            </button>

            <div className="flex items-center gap-3 mb-5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center">
                <Stethoscope size={24} />
              </div>
              <div>
                <h3 className="text-lg font-black text-gray-900 dark:text-white">
                  Onboard Verified Doctor
                </h3>
                <p className="text-xs text-gray-400">
                  Add genuine doctor profile with clinical council credentials & fees
                </p>
              </div>
            </div>

            <form onSubmit={handleAddDoctor} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Doctor Name */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Doctor Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Dr. Amit Sharma"
                    value={newDoctor.full_name}
                    onChange={(e) => setNewDoctor({ ...newDoctor, full_name: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Specialty */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Medical Specialty *
                  </label>
                  <select
                    value={newDoctor.specialty_slug}
                    onChange={(e) => setNewDoctor({ ...newDoctor, specialty_slug: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  >
                    {CARE_SPECIALTIES.map(s => (
                      <option key={s.slug} value={s.slug}>
                        {s.title} ({s.subtitle})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Qualification */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Medical Qualifications
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. MBBS, MD (Medicine)"
                    value={newDoctor.qualification}
                    onChange={(e) => setNewDoctor({ ...newDoctor, qualification: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Experience */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Experience (Years)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={newDoctor.experience_years}
                    onChange={(e) => setNewDoctor({ ...newDoctor, experience_years: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Council Registration */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Medical Council Reg. Number
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. BR-49201 or 251352"
                    value={newDoctor.council_registration_number}
                    onChange={(e) => setNewDoctor({ ...newDoctor, council_registration_number: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Council State */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    State Medical Council
                  </label>
                  <select
                    value={newDoctor.council_state}
                    onChange={(e) => setNewDoctor({ ...newDoctor, council_state: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  >
                    {STATE_MEDICAL_COUNCILS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* ABDM HPR ID */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    ABDM HPR ID (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="14-digit HPR ID"
                    value={newDoctor.hpr_id}
                    onChange={(e) => setNewDoctor({ ...newDoctor, hpr_id: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Council Certificate Upload */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Council Certificate (Optional)
                  </label>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-dashed border-gray-300 dark:border-white/20 bg-gray-50 dark:bg-black/30 text-xs font-bold text-gray-700 dark:text-gray-200 cursor-pointer hover:border-emerald-500">
                      <Upload size={13} className="text-emerald-500" />
                      <span>
                        {isUploadingAdminCert
                          ? 'Uploading...'
                          : newDoctor.council_certificate_url
                          ? 'Replace Certificate'
                          : 'Upload JPG / PDF'}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        className="hidden"
                        disabled={isUploadingAdminCert}
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          if (!file) return
                          setIsUploadingAdminCert(true)
                          try {
                            const url = await uploadDoctorCertificate(file)
                            setNewDoctor((prev) => ({ ...prev, council_certificate_url: url }))
                            toast.success('Certificate uploaded!')
                          } catch (err) {
                            toast.error(err.message || 'Upload failed')
                          } finally {
                            setIsUploadingAdminCert(false)
                            e.target.value = ''
                          }
                        }}
                      />
                    </label>
                    {newDoctor.council_certificate_url && (
                      <a
                        href={newDoctor.council_certificate_url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        title="Preview Certificate"
                      >
                        <Eye size={14} />
                      </a>
                    )}
                  </div>
                </div>

                {/* Clinic Name */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Clinic / Hospital Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. City Health Care Clinic"
                    value={newDoctor.clinic_name}
                    onChange={(e) => setNewDoctor({ ...newDoctor, clinic_name: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Clinic Address */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Clinic Address
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Boring Road Crossing, Patna"
                    value={newDoctor.clinic_address}
                    onChange={(e) => setNewDoctor({ ...newDoctor, clinic_address: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* City */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={newDoctor.city}
                    onChange={(e) => setNewDoctor({ ...newDoctor, city: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Phone */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Doctor Phone
                  </label>
                  <input
                    type="tel"
                    placeholder="e.g. +91 9876543210"
                    value={newDoctor.phone}
                    onChange={(e) => setNewDoctor({ ...newDoctor, phone: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Email */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Doctor Email
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. doctor@clinic.com"
                    value={newDoctor.email}
                    onChange={(e) => setNewDoctor({ ...newDoctor, email: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* OPD Fee */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    OPD Consultation Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={newDoctor.consultation_fee}
                    onChange={(e) => setNewDoctor({ ...newDoctor, consultation_fee: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                {/* Teleconsult Fee */}
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                    Video Teleconsult Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={newDoctor.teleconsult_fee}
                    onChange={(e) => setNewDoctor({ ...newDoctor, teleconsult_fee: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* Photo URL */}
              <div>
                <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">
                  Doctor Photo / Avatar URL (Optional)
                </label>
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/photo-..."
                  value={newDoctor.avatar_url}
                  onChange={(e) => setNewDoctor({ ...newDoctor, avatar_url: e.target.value })}
                  className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>

              {/* Toggles */}
              <div className="flex items-center gap-6 pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={newDoctor.is_verified}
                    onChange={(e) => setNewDoctor({ ...newDoctor, is_verified: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span>Mark as NMC Verified</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-gray-700 dark:text-gray-300">
                  <input
                    type="checkbox"
                    checked={newDoctor.is_online}
                    onChange={(e) => setNewDoctor({ ...newDoctor, is_online: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <span>Available Online Today</span>
                </label>
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setIsAddDoctorModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDoctor}
                  className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-600/20 disabled:opacity-50 transition-all flex items-center gap-2"
                >
                  {isSubmittingDoctor ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" />
                      <span>Onboarding...</span>
                    </>
                  ) : (
                    <>
                      <Check size={14} />
                      <span>Confirm & Onboard Doctor</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: COUNCIL CERTIFICATE PREVIEW */}
      {previewCertificateDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewCertificateDoc(null)}
        >
          <div
            className="bg-white dark:bg-[#161e27] border border-gray-200 dark:border-white/10 rounded-3xl max-w-3xl w-full h-[85vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-gray-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-base font-black text-gray-900 dark:text-white">
                  {previewCertificateDoc.full_name} — Council Certificate
                </h4>
                <p className="text-xs font-mono text-gray-500 dark:text-gray-400">
                  Reg: {previewCertificateDoc.council_registration_number || 'N/A'} • {previewCertificateDoc.council_state || 'Bihar'} Council
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenNmcVerify(previewCertificateDoc)}
                  className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <ExternalLink size={13} /> Verify on NMC IMR
                </button>
                <a
                  href={previewCertificateDoc.council_certificate_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-200 text-xs font-bold flex items-center gap-1"
                >
                  <ExternalLink size={13} /> Open Tab
                </a>
                {!previewCertificateDoc.is_verified && (
                  <button
                    type="button"
                    onClick={() => toggleDoctorVerification(previewCertificateDoc)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Approve Doctor
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewCertificateDoc(null)}
                  className="p-2 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-500 hover:text-gray-900 dark:hover:text-white cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-gray-100 dark:bg-black/60 p-4 flex items-center justify-center overflow-auto">
              {previewCertificateDoc.council_certificate_url?.toLowerCase().includes('.pdf') ? (
                <iframe
                  src={previewCertificateDoc.council_certificate_url}
                  title="Council Registration Certificate PDF"
                  className="w-full h-full rounded-xl bg-white"
                />
              ) : (
                <img
                  src={previewCertificateDoc.council_certificate_url}
                  alt="Council Registration Certificate"
                  className="max-h-full max-w-full object-contain rounded-xl shadow-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: APPOINTMENT DETAIL INSPECTOR */}
      {selectedAppointment && (() => {
        const apt = selectedAppointment
        const doc = apt.care_doctors
        const rx = Array.isArray(apt.care_prescriptions) ? apt.care_prescriptions[0] : apt.care_prescriptions
        const attachments = Array.isArray(apt.attachments) ? apt.attachments : []
        const isTele = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'
        const fee = apt.fee_amount ?? apt.consultation_fee ?? 0

        return (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setSelectedAppointment(null)}
          >
            <div
              className="bg-white dark:bg-[#161e27] border border-gray-200 dark:border-white/10 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl my-auto text-left"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-gray-200 dark:border-white/10 flex items-center justify-between gap-3 bg-gray-50/70 dark:bg-white/[0.02]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white font-mono font-black flex flex-col items-center justify-center shrink-0">
                    <span className="text-[10px] uppercase opacity-80">Token</span>
                    <span className="text-lg leading-none">#{apt.token_number || '1'}</span>
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-lg font-black text-gray-900 dark:text-white truncate">
                        {apt.patient_name}
                      </h4>
                      <span className={`text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                        apt.status === 'completed'
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : apt.status === 'in_consultation'
                          ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                          : apt.status === 'cancelled'
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                      }`}>
                        {apt.status?.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-gray-500 dark:text-gray-400 mt-0.5">
                      Ref: {apt.appointment_number || apt.id} • {isTele ? 'Video Teleconsult' : 'In-Clinic OPD'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedAppointment(null)}
                  className="p-2 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-500 hover:text-gray-900 dark:hover:text-white cursor-pointer shrink-0"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 overflow-y-auto space-y-5 text-sm">
                {/* Patient & Schedule Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10 space-y-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 block">
                      Patient Information
                    </span>
                    <p className="font-black text-gray-900 dark:text-white text-base">{apt.patient_name}</p>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      {apt.patient_age ? `${apt.patient_age} yrs` : 'Age N/A'}
                      {apt.patient_gender ? ` • ${apt.patient_gender}` : ''}
                    </p>
                    {apt.patient_phone && (
                      <a
                        href={`tel:${apt.patient_phone}`}
                        className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        <Phone size={13} /> {apt.patient_phone}
                      </a>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10 space-y-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 block">
                      Slot &amp; Payment
                    </span>
                    <p className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                      <Calendar size={13} className="text-emerald-500" />
                      <span>{apt.appointment_date || 'N/A'} • {apt.time_slot || apt.slot_time || 'Walk-in'}</span>
                    </p>
                    <p className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1.5">
                      <IndianRupee size={13} className="text-emerald-500" />
                      <span>₹{fee} • {(apt.payment_status || 'pay_at_clinic').replace(/_/g, ' ')}</span>
                    </p>
                    {apt.created_at && (
                      <p className="text-[11px] text-gray-400 flex items-center gap-1.5">
                        <Clock size={12} /> Booked: {new Date(apt.created_at).toLocaleString('en-IN')}
                      </p>
                    )}
                  </div>
                </div>

                {/* Symptoms */}
                <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10 space-y-1">
                  <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 block">
                    Reported Symptoms / Reason
                  </span>
                  <p className="text-sm font-semibold text-gray-800 dark:text-gray-200">
                    {apt.symptoms || apt.symptoms_description || 'General Clinical Consultation'}
                  </p>
                </div>

                {/* Consulting Doctor */}
                <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-500/[0.06] border border-emerald-200/70 dark:border-emerald-500/20 space-y-1.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400 block">
                    Consulting Practitioner
                  </span>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-black text-gray-900 dark:text-white text-base">
                        {doc?.full_name || 'Assigned Doctor'}
                      </p>
                      <p className="text-xs text-gray-600 dark:text-gray-300 font-medium">
                        {doc?.qualification || 'RMP'} • {doc?.clinic_name || 'Clinic'}{doc?.city ? `, ${doc.city}` : ''}
                      </p>
                    </div>
                    {doc?.council_registration_number && (
                      <span className="text-xs font-mono font-bold px-2.5 py-1 rounded-lg bg-white dark:bg-black/30 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                        Reg: {doc.council_registration_number} ({doc.council_state || 'Bihar'})
                      </span>
                    )}
                  </div>
                  {isTele && apt.meeting_room_id && (
                    <p className="text-xs font-mono text-gray-500 dark:text-gray-400 flex items-center gap-1.5 pt-1">
                      <Video size={13} className="text-emerald-500" />
                      <span>Room: {apt.meeting_room_id}{apt.call_status ? ` • Call: ${apt.call_status}` : ''}</span>
                    </p>
                  )}
                </div>

                {/* Uploaded Patient Reports */}
                {attachments.length > 0 && (
                  <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10 space-y-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                      <Paperclip size={12} /> Patient Uploaded Reports ({attachments.length})
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {attachments.map((att, idx) => (
                        <a
                          key={idx}
                          href={att.url}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 text-xs font-bold text-sky-600 dark:text-sky-400 hover:border-sky-500 flex items-center gap-1.5"
                        >
                          <FileText size={13} />
                          <span>{att.name || `Report ${idx + 1}`}</span>
                          <ExternalLink size={11} />
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Consultation Audio Recording Vault (Admin Only) */}
                {apt.recording_path && (
                  <div className="p-4 rounded-2xl bg-rose-50/60 dark:bg-rose-500/[0.07] border border-rose-200 dark:border-rose-500/25 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-[11px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                        <Mic size={13} /> Saved Consultation Audio Recording
                      </span>
                      <span className="text-[11px] font-mono font-bold text-gray-600 dark:text-gray-300">
                        Duration: {Math.floor((apt.recording_duration_sec || 0) / 60)}m {(apt.recording_duration_sec || 0) % 60}s •{' '}
                        {((apt.recording_size_bytes || 0) / 1024).toFixed(0)} KB
                      </span>
                    </div>

                    {recordingPlaybackUrl ? (
                      <div className="space-y-2.5">
                        <audio
                          src={recordingPlaybackUrl}
                          controls
                          autoPlay
                          className="w-full h-10"
                        />
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <a
                            href={recordingPlaybackUrl}
                            download={`${apt.appointment_number || apt.id}-audio.webm`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-white/10 border border-gray-200 dark:border-white/15 text-xs font-bold text-gray-800 dark:text-white inline-flex items-center gap-1.5"
                          >
                            <Download size={13} /> Download Audio
                          </a>
                          <button
                            type="button"
                            disabled={deletingRecording}
                            onClick={() => handleDeleteRecording(apt)}
                            className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 size={13} /> {deletingRecording ? 'Deleting...' : 'Delete Audio File'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <span className="text-xs text-gray-600 dark:text-gray-300">
                          {apt.recorded_at ? `Saved on ${new Date(apt.recorded_at).toLocaleString('en-IN')}` : 'Stored privately'}{' '}
                          ({apt.recording_storage_project === 'external_kxc' ? 'Overflow Vault' : 'Primary Storage'})
                        </span>
                        <button
                          type="button"
                          disabled={loadingRecordingUrl}
                          onClick={() => handleLoadRecordingUrl(apt)}
                          className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                        >
                          <Mic size={13} /> {loadingRecordingUrl ? 'Loading Audio...' : 'Play Audio Recording'}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Issued Digital Prescription */}
                {rx && (
                  <div className="p-4 rounded-2xl bg-purple-50/60 dark:bg-purple-500/[0.07] border border-purple-200 dark:border-purple-500/25 space-y-2">
                    <span className="text-[11px] font-black uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                      <FileText size={12} /> Issued Digital Prescription
                    </span>
                    <p className="text-xs font-bold text-gray-900 dark:text-white">
                      Diagnosis: {rx.diagnosis}
                    </p>
                    {Array.isArray(rx.medicines) && rx.medicines.length > 0 && (
                      <div className="space-y-1 bg-white dark:bg-black/30 p-3 rounded-xl border border-purple-200/60 dark:border-white/10">
                        {rx.medicines.map((m, idx) => (
                          <div key={idx} className="flex justify-between gap-2 text-xs text-gray-700 dark:text-gray-200">
                            <span className="font-semibold">{m.name}</span>
                            <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                              {m.dosage} ({m.duration})
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                    {rx.general_advice && (
                      <p className="text-xs text-gray-600 dark:text-gray-300">
                        <strong>Advice:</strong> {rx.general_advice}
                      </p>
                    )}
                  </div>
                )}

                {/* Patient Reported Issues on This Appointment */}
                {(() => {
                  const aptIssues = careIssues.filter(
                    (t) =>
                      t.care_appointment_id === apt.id ||
                      (apt.appointment_number && String(t.subject || '').includes(apt.appointment_number))
                  )
                  if (aptIssues.length === 0) return null
                  return (
                    <div className="p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-500/[0.07] border border-rose-200 dark:border-rose-500/30 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-black uppercase tracking-wider text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                          <AlertTriangle size={13} /> Patient Reported Issues ({aptIssues.length})
                        </span>
                      </div>
                      <div className="space-y-2">
                        {aptIssues.map((t) => (
                          <div
                            key={t.id}
                            className="p-3 rounded-xl bg-white dark:bg-black/30 border border-rose-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-gray-900 dark:text-white truncate">
                                {t.issue_category || t.subject}
                              </p>
                              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                Status: <strong className="uppercase">{t.status}</strong> • {new Date(t.created_at).toLocaleString('en-IN')}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => openIssueThread(t)}
                              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer shrink-0"
                            >
                              Open &amp; Reply
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })()}

                {/* Admin Status Update Controls */}
                <div className="pt-3 border-t border-gray-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-gray-400">Admin Status Control:</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {['booked', 'in_consultation', 'completed', 'cancelled'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={isUpdatingAptStatus || apt.status === st}
                        onClick={() => handleUpdateAppointmentStatus(apt.id, st)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer disabled:opacity-50 ${
                          apt.status === st
                            ? 'bg-emerald-600 text-white'
                            : 'bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-700 dark:text-gray-200'
                        }`}
                      >
                        {st.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* MODAL: CARE ISSUE THREAD & ADMIN REPLY */}
      {selectedIssue && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedIssue(null)}
        >
          <div
            className="bg-white dark:bg-[#161e27] border border-gray-200 dark:border-white/10 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl my-auto text-left"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-6 py-4 border-b border-gray-200 dark:border-white/10 flex items-center justify-between gap-3 bg-gray-50/70 dark:bg-white/[0.02]">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono text-xs font-black text-rose-500">
                    #{String(selectedIssue.id).slice(0, 8).toUpperCase()}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    selectedIssue.status === 'open'
                      ? 'bg-rose-500/15 text-rose-500'
                      : selectedIssue.status === 'in_progress'
                      ? 'bg-amber-500/15 text-amber-500'
                      : 'bg-emerald-500/15 text-emerald-500'
                  }`}>
                    {String(selectedIssue.status || 'open').replace(/_/g, ' ')}
                  </span>
                </div>
                <h4 className="text-base font-black text-gray-900 dark:text-white truncate mt-0.5">
                  {selectedIssue.issue_category || selectedIssue.subject}
                </h4>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Patient: {selectedIssue.users?.full_name || selectedIssue.patient_name || 'Patient'}
                  {(selectedIssue.patient_phone || selectedIssue.users?.phone || selectedIssue.users?.email)
                    ? ` • ${selectedIssue.patient_phone || selectedIssue.users?.phone || selectedIssue.users?.email}`
                    : ''}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedIssue(null)}
                className="p-2 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-500 hover:text-gray-900 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>

            {/* Status Quick Controls */}
            <div className="px-6 py-3 border-b border-gray-200 dark:border-white/10 bg-gray-50/40 dark:bg-black/20 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {['open', 'in_progress', 'resolved'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={selectedIssue.status === st}
                    onClick={() => handleUpdateIssueStatus(selectedIssue.id, st)}
                    className={`px-3 py-1 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer disabled:opacity-40 ${
                      selectedIssue.status === st
                        ? 'bg-emerald-600 text-white'
                        : 'bg-gray-200/70 dark:bg-white/10 text-gray-700 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-white/15'
                    }`}
                  >
                    {st.replace('_', ' ')}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {(() => {
                  const linkedApt = getAppointmentForTicket(selectedIssue)
                  if (!linkedApt) return null
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedIssue(null)
                        setSelectedAppointment(linkedApt)
                      }}
                      className="px-3 py-1 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-xs font-bold cursor-pointer"
                    >
                      Inspect Token #{linkedApt.token_number || '1'}
                    </button>
                  )
                })()}
                <button
                  type="button"
                  onClick={() => handleDeleteIssue(selectedIssue.id)}
                  className="p-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 cursor-pointer"
                  title="Delete ticket"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            {/* Messages Thread */}
            <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-gray-50/50 dark:bg-black/20">
              <div className="p-3.5 rounded-2xl bg-white dark:bg-[#1e2631] border border-gray-200 dark:border-white/10 space-y-1">
                <span className="text-[10px] font-black uppercase text-rose-500 tracking-wider">Submitted Report Details</span>
                <p className="text-xs text-gray-800 dark:text-gray-200 whitespace-pre-wrap leading-relaxed">
                  {selectedIssue.message}
                </p>
              </div>

              {loadingIssueMessages ? (
                <p className="text-xs text-gray-400 text-center py-6">Loading conversation messages...</p>
              ) : (
                issueMessages.map((msg, idx) => {
                  const isAgent = msg.sender_role === 'agent'
                  const isSystem = msg.sender_role === 'system'
                  if (isSystem) {
                    return (
                      <div key={msg.id || idx} className="text-center">
                        <span className="px-3 py-1 rounded-lg bg-gray-200/70 dark:bg-white/5 text-gray-500 dark:text-gray-400 text-[10px] font-bold uppercase">
                          {msg.message}
                        </span>
                      </div>
                    )
                  }
                  return (
                    <div key={msg.id || idx} className={`flex ${isAgent ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[80%] p-3 rounded-2xl text-xs whitespace-pre-wrap leading-relaxed ${
                        isAgent
                          ? 'bg-emerald-600 text-white rounded-br-none'
                          : 'bg-white dark:bg-[#1e2631] text-gray-900 dark:text-white border border-gray-200 dark:border-white/10 rounded-bl-none'
                      }`}>
                        {isAgent && (
                          <span className="text-[9px] font-black uppercase text-white/80 block mb-0.5">Care Admin Reply</span>
                        )}
                        <p>{msg.message}</p>
                        <span className={`text-[9px] block text-right mt-1 ${isAgent ? 'text-white/70' : 'text-gray-400'}`}>
                          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Reply Form */}
            <form onSubmit={handleSendIssueReply} className="p-4 border-t border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/[0.02] flex items-center gap-2">
              <input
                type="text"
                value={adminReplyText}
                onChange={(e) => setAdminReplyText(e.target.value)}
                placeholder="Write a reply to the patient (syncs live to Patient Support Chat & Detail Page)..."
                className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-black/30 border border-gray-200 dark:border-white/10 text-xs text-gray-900 dark:text-white outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={!adminReplyText.trim() || sendingIssueReply}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send size={14} />
                <span>{sendingIssueReply ? 'Sending...' : 'Send Reply'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADMIN EDIT DOCTOR PROFILE & LOCKED CREDENTIALS */}
      {editingDoctor && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setEditingDoctor(null)}
        >
          <div
            className="bg-white dark:bg-[#161e27] border border-gray-200 dark:border-white/10 rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl my-auto text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-gray-200 dark:border-white/10 flex items-center justify-between bg-gray-50/70 dark:bg-white/[0.02]">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                  <Pencil size={18} />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-black text-gray-900 dark:text-white truncate">
                    Edit Doctor Details (Admin Control)
                  </h3>
                  <p className="text-xs text-gray-400">
                    Admin can edit verified credentials, registration, fees, and clinic details.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingDoctor(null)}
                className="p-2 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-500 hover:text-gray-900 dark:hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEditedDoctor} className="p-6 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Doctor Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editingDoctor.full_name}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, full_name: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Specialty *</label>
                  <select
                    value={editingDoctor.specialty_slug}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, specialty_slug: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  >
                    {CARE_SPECIALTIES.map((s) => (
                      <option key={s.slug} value={s.slug}>{s.title}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Qualification</label>
                  <input
                    type="text"
                    value={editingDoctor.qualification}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, qualification: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Experience (Years)</label>
                  <input
                    type="number"
                    min="0"
                    max="70"
                    value={editingDoctor.experience_years}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, experience_years: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Medical Reg Number</label>
                  <input
                    type="text"
                    value={editingDoctor.council_registration_number}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, council_registration_number: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">State Medical Council</label>
                  <select
                    value={editingDoctor.council_state}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, council_state: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  >
                    {STATE_MEDICAL_COUNCILS.map((c) => (
                      <option key={c.value} value={c.value}>{c.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">ABDM HPR ID</label>
                  <input
                    type="text"
                    value={editingDoctor.hpr_id}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, hpr_id: e.target.value })}
                    placeholder="14-digit HPR ID"
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Council Certificate</label>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-dashed border-gray-300 dark:border-white/20 bg-gray-50 dark:bg-black/30 text-xs font-bold text-gray-700 dark:text-gray-200 cursor-pointer hover:border-emerald-500">
                      {isUploadingEditCert ? <RefreshCw size={13} className="animate-spin text-emerald-500" /> : <Upload size={13} className="text-emerald-500" />}
                      <span>{isUploadingEditCert ? 'Uploading...' : editingDoctor.council_certificate_url ? 'Replace Certificate' : 'Upload Certificate'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        className="hidden"
                        disabled={isUploadingEditCert}
                        onChange={async (e) => {
                          const file = e.target.files?.[0]
                          if (!file) return
                          setIsUploadingEditCert(true)
                          try {
                            const url = await uploadDoctorCertificate(file)
                            setEditingDoctor((prev) => ({ ...prev, council_certificate_url: url }))
                            toast.success('Certificate uploaded!')
                          } catch (err) {
                            toast.error(err.message || 'Upload failed')
                          } finally {
                            setIsUploadingEditCert(false)
                            e.target.value = ''
                          }
                        }}
                      />
                    </label>
                    {editingDoctor.council_certificate_url && (
                      <a
                        href={editingDoctor.council_certificate_url}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        title="Preview Certificate"
                      >
                        <Eye size={14} />
                      </a>
                    )}
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">In-Clinic Fee (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={editingDoctor.consultation_fee}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, consultation_fee: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Video Call Fee (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={editingDoctor.teleconsult_fee}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, teleconsult_fee: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Clinic / Hospital Name</label>
                  <input
                    type="text"
                    value={editingDoctor.clinic_name}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, clinic_name: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">City</label>
                  <input
                    type="text"
                    value={editingDoctor.city}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, city: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Contact Phone</label>
                  <input
                    type="tel"
                    value={editingDoctor.phone}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, phone: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-mono font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Email</label>
                  <input
                    type="email"
                    value={editingDoctor.email}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, email: e.target.value })}
                    className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Clinic Address &amp; Landmark</label>
                <input
                  type="text"
                  value={editingDoctor.clinic_address}
                  onChange={(e) => setEditingDoctor({ ...editingDoctor, clinic_address: e.target.value })}
                  className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2.5 text-xs font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-gray-700 dark:text-gray-300 block mb-1">Bio / Notes</label>
                <textarea
                  rows={2}
                  value={editingDoctor.bio}
                  onChange={(e) => setEditingDoctor({ ...editingDoctor, bio: e.target.value })}
                  className="w-full bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 rounded-xl px-3.5 py-2 text-xs text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>

              {/* Admin Subscription Override: Clinic Reception Desk (Call / WhatsApp) */}
              <div className="p-3.5 rounded-2xl bg-teal-500/[0.06] border border-teal-500/25 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-black text-gray-900 dark:text-white block">
                      OzoCare Clinic Pro Subscription (Call, Address, Maps &amp; Priority)
                    </span>
                    <span className="text-[11px] text-gray-500 dark:text-gray-400">
                      {editingDoctor.reception_desk_expires_at && new Date(editingDoctor.reception_desk_expires_at).getTime() > Date.now()
                        ? `Active until ${new Date(editingDoctor.reception_desk_expires_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} (${editingDoctor.reception_desk_plan_id || 'admin_grant'})`
                        : 'Not Subscribed (Public Phone, Street Address, Maps & Notice hidden)'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { days: 30, label: '+30 Days', id: 'monthly' },
                      { days: 90, label: '+90 Days', id: 'quarterly' },
                      { days: 365, label: '+1 Year', id: 'yearly' }
                    ].map((grant) => (
                      <button
                        key={grant.days}
                        type="button"
                        onClick={() => {
                          const baseMs = editingDoctor.reception_desk_expires_at
                            ? Math.max(Date.now(), new Date(editingDoctor.reception_desk_expires_at).getTime())
                            : Date.now()
                          setEditingDoctor({
                            ...editingDoctor,
                            reception_desk_plan_id: grant.id,
                            reception_desk_expires_at: new Date(baseMs + grant.days * 86400000).toISOString(),
                            show_reception_contact: true
                          })
                        }}
                        className="px-2.5 py-1 rounded-lg bg-teal-600/15 hover:bg-teal-600/25 border border-teal-500/30 text-[11px] font-black text-teal-700 dark:text-teal-300 cursor-pointer"
                      >
                        {grant.label}
                      </button>
                    ))}
                    {editingDoctor.reception_desk_expires_at && (
                      <button
                        type="button"
                        onClick={() =>
                          setEditingDoctor({
                            ...editingDoctor,
                            reception_desk_plan_id: null,
                            reception_desk_expires_at: '',
                            show_reception_contact: false
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[11px] font-black text-rose-600 dark:text-rose-300 cursor-pointer"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    disabled={!editingDoctor.reception_desk_expires_at || new Date(editingDoctor.reception_desk_expires_at).getTime() <= Date.now()}
                    checked={Boolean(editingDoctor.show_reception_contact)}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, show_reception_contact: e.target.checked })}
                    className="w-4 h-4 rounded accent-teal-600 cursor-pointer disabled:opacity-40"
                  />
                  <span>Show Call Clinic &amp; WhatsApp buttons on doctor&apos;s public profile</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-white/10">
                <label className="flex items-center gap-2 text-xs font-bold text-gray-700 dark:text-gray-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingDoctor.is_verified}
                    onChange={(e) => setEditingDoctor({ ...editingDoctor, is_verified: e.target.checked })}
                    className="w-4 h-4 rounded text-emerald-600 cursor-pointer"
                  />
                  <span>Verified Doctor (Credentials Locked on Doctor Portal)</span>
                </label>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setEditingDoctor(null)}
                    className="px-4 py-2 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-600 dark:text-gray-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEditDoctor}
                    className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Save size={14} />
                    <span>{isSavingEditDoctor ? 'Saving...' : 'Save Doctor Changes'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  )
}
