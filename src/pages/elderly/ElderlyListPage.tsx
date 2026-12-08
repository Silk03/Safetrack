import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Search,
  Plus,
  QrCode,
  Lock,
  User,
  HeartHandshake,
  CheckCircle2,
  Trash2,
  AlertCircle,
  Sparkles,
  Archive,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { QRCodeSVG } from 'qrcode.react'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { EmptyState } from '../../components/ui/EmptyState'
import { ElderlyCard } from '../../components/elderly/ElderlyCard'
import { ElderlyQrModal } from '../../components/elderly/ElderlyQrModal'
import { useAuth } from '../../hooks/useAuth'
import {
  subscribeToElderlyList,
  getLocalElderlyRecords,
  createElderlyProfile,
  updateElderlyProfile,
  deleteElderlyProfile,
  archiveElderlyProfile,
  restoreElderlyProfile,
} from '../../services/elderly/elderlyService'
import { generateSecureQrToken, getEffectivePublicUrl } from '../../services/qr/qrService'
import { MOCK_ELDERLY_PROFILES } from '../../utils/mockData'
import { calculateAge } from '../../utils/date'
import { elderlyFormSchema, type ElderlyFormData } from '../../schemas/elderlySchema'
import type { ElderlyProfile } from '../../types'

export function ElderlyListPage() {
  const { user, isDemoMode } = useAuth()
  const [elderlyList, setElderlyList] = useState<ElderlyProfile[]>(() =>
    isDemoMode ? getLocalElderlyRecords() : [],
  )
  const [isLoading, setIsLoading] = useState(!isDemoMode)
  const [firestoreError, setFirestoreError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'deactivated'>('all')

  // Modals state
  const [isRegisterOpen, setIsRegisterOpen] = useState(false)
  const [editingProfile, setEditingProfile] = useState<ElderlyProfile | null>(null)
  const [selectedProfile, setSelectedProfile] = useState<ElderlyProfile | null>(null)
  const [deletingProfile, setDeletingProfile] = useState<ElderlyProfile | null>(null)
  const [qrModalProfile, setQrModalProfile] = useState<ElderlyProfile | null>(null)
  const [isNewRegistrationQr, setIsNewRegistrationQr] = useState(false)

  // Notifications
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  )
  const [isSeeding, setIsSeeding] = useState(false)

  // Hook form for Registration
  const {
    register: registerField,
    handleSubmit: handleRegisterSubmit,
    reset: resetRegisterForm,
    formState: { errors: registerErrors, isSubmitting: isRegisterSubmitting },
  } = useForm<ElderlyFormData>({
    resolver: zodResolver(elderlyFormSchema),
    defaultValues: {
      fullName: '',
      dateOfBirth: '',
      gender: 'Female',
      photoUrl: '',
      privateAddress: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      assistanceInstructions: '',
      safetyNotes: '',
    },
  })

  // Hook form for Editing
  const {
    register: editField,
    handleSubmit: handleEditSubmit,
    reset: resetEditForm,
    formState: { errors: editErrors, isSubmitting: isEditSubmitting },
  } = useForm<ElderlyFormData>({
    resolver: zodResolver(elderlyFormSchema),
  })

  // Subscribe to live Firestore collection
  useEffect(() => {
    const unsubscribe = subscribeToElderlyList(
      (profiles) => {
        setElderlyList(profiles)
        setIsLoading(false)
        setFirestoreError(null)
      },
      (error) => {
        setFirestoreError(error.message || 'Failed to sync elderly records.')
        setIsLoading(false)
      },
      user?.uid,
      isDemoMode,
    )

    return () => unsubscribe()
  }, [user?.uid, isDemoMode])

  // Auto-dismiss toast notification cleanly
  useEffect(() => {
    if (!notification) return
    const timer = setTimeout(() => setNotification(null), 4500)
    return () => clearTimeout(timer)
  }, [notification])

  // Auto-populate edit form when editingProfile is set
  useEffect(() => {
    if (editingProfile) {
      resetEditForm({
        fullName: editingProfile.fullName,
        dateOfBirth: editingProfile.dateOfBirth,
        gender: editingProfile.gender,
        photoUrl: editingProfile.photoUrl || '',
        privateAddress: editingProfile.privateAddress,
        emergencyContactName: editingProfile.emergencyContactName,
        emergencyContactPhone: editingProfile.emergencyContactPhone,
        assistanceInstructions: editingProfile.assistanceInstructions,
        safetyNotes: editingProfile.safetyNotes || '',
      })
    }
  }, [editingProfile, resetEditForm])

  // Filter and search logic
  const filteredList = elderlyList.filter((item) => {
    const matchesSearch =
      item.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.emergencyContactName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.emergencyContactPhone.includes(searchQuery)
    const matchesStatus = filterStatus === 'all' ? true : item.qrStatus === filterStatus
    return matchesSearch && matchesStatus
  })

  // Handle registration submission to Firestore with local fallback
  const onRegisterSubmit = async (data: ElderlyFormData) => {
    try {
      const qrToken = generateSecureQrToken()

      const newProfile = await createElderlyProfile({
        caregiverId: user?.uid || 'unassigned',
        fullName: data.fullName,
        dateOfBirth: data.dateOfBirth,
        gender: data.gender,
        photoUrl: data.photoUrl || undefined,
        privateAddress: data.privateAddress,
        emergencyContactName: data.emergencyContactName,
        emergencyContactPhone: data.emergencyContactPhone,
        assistanceInstructions: data.assistanceInstructions,
        safetyNotes: data.safetyNotes || '',
        qrToken,
        qrStatus: 'active',
      })

      // Immediate optimistic update so it instantly appears
      setElderlyList((prev) => [newProfile, ...prev.filter((p) => p.id !== newProfile.id)])
      resetRegisterForm()
      setIsRegisterOpen(false)
      setIsNewRegistrationQr(true)
      setQrModalProfile(newProfile)
      setNotification({
        type: 'success',
        message: `Registered ${data.fullName}. Emergency QR bracelet is now active.`,
      })
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to register senior profile.'
      setNotification({ type: 'error', message: errorMsg })
    }
  }

  // Handle edit submission
  const onEditSubmit = async (data: ElderlyFormData) => {
    if (!editingProfile) return
    try {
      await updateElderlyProfile(
        editingProfile.id,
        {
          fullName: data.fullName,
          dateOfBirth: data.dateOfBirth,
          gender: data.gender,
          photoUrl: data.photoUrl || undefined,
          privateAddress: data.privateAddress,
          emergencyContactName: data.emergencyContactName,
          emergencyContactPhone: data.emergencyContactPhone,
          assistanceInstructions: data.assistanceInstructions,
          safetyNotes: data.safetyNotes || '',
        },
        editingProfile.qrToken,
      )

      setEditingProfile(null)
      setNotification({
        type: 'success',
        message: `Updated profile and public assistance data for ${data.fullName}.`,
      })
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to update record.'
      setNotification({ type: 'error', message: errorMsg })
    }
  }

  // Handle archive (deactivate QR bracelet without deleting medical profile)
  const handleArchive = async (profile: ElderlyProfile) => {
    const prevStatus = profile.qrStatus
    setElderlyList((prev) =>
      prev.map((p) => (p.id === profile.id ? { ...p, qrStatus: 'deactivated' } : p)),
    )

    try {
      await archiveElderlyProfile(profile.id, profile.qrToken)
      setNotification({
        type: 'success',
        message: `Archived profile for ${profile.fullName}. Emergency QR bracelet is now deactivated.`,
      })
    } catch (err) {
      setElderlyList((prev) =>
        prev.map((p) => (p.id === profile.id ? { ...p, qrStatus: prevStatus } : p)),
      )
      setNotification({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to archive senior profile.',
      })
    }
  }

  // Handle restore (reactivate QR bracelet)
  const handleRestore = async (profile: ElderlyProfile) => {
    const prevStatus = profile.qrStatus
    setElderlyList((prev) =>
      prev.map((p) => (p.id === profile.id ? { ...p, qrStatus: 'active' } : p)),
    )

    try {
      await restoreElderlyProfile(profile.id, profile.qrToken)
      setNotification({
        type: 'success',
        message: `Restored ${profile.fullName}. Emergency QR bracelet is active again.`,
      })
    } catch (err) {
      setElderlyList((prev) =>
        prev.map((p) => (p.id === profile.id ? { ...p, qrStatus: prevStatus } : p)),
      )
      setNotification({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to restore senior profile.',
      })
    }
  }

  // Handle deletion
  const confirmDelete = async () => {
    if (!deletingProfile) return
    const target = deletingProfile
    setDeletingProfile(null)

    try {
      await deleteElderlyProfile(target.id, target.qrToken)
      setElderlyList((prev) => prev.filter((p) => p.id !== target.id))
      setNotification({
        type: 'success',
        message: `Permanently removed record for ${target.fullName}.`,
      })
    } catch (err: unknown) {
      setNotification({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to delete senior profile.',
      })
    }
  }

  // Quick Seed Sample Data
  const handleSeedSampleData = async () => {
    setIsSeeding(true)
    try {
      for (const sample of MOCK_ELDERLY_PROFILES) {
        await createElderlyProfile({
          caregiverId: user?.uid || 'demo-caregiver',
          fullName: sample.fullName,
          dateOfBirth: sample.dateOfBirth,
          gender: sample.gender,
          photoUrl: sample.photoUrl,
          privateAddress: sample.privateAddress,
          emergencyContactName: sample.emergencyContactName,
          emergencyContactPhone: sample.emergencyContactPhone,
          assistanceInstructions: sample.assistanceInstructions,
          safetyNotes: sample.safetyNotes,
          qrToken: sample.qrToken,
          qrStatus: sample.qrStatus,
        })
      }
      setNotification({
        type: 'success',
        message: 'Successfully loaded 4 sample senior profiles!',
      })
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to load sample seniors.'
      setNotification({ type: 'error', message: errorMsg })
    } finally {
      setIsSeeding(false)
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Elderly Registry
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage senior profiles, emergency contact records, and identification bracelets.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isDemoMode && elderlyList.length === 0 && !isLoading && (
            <Button
              variant="outline"
              size="md"
              onClick={handleSeedSampleData}
              isLoading={isSeeding}
              className="text-xs"
            >
              <Sparkles className="w-4 h-4 text-primary" />
              Load Starter Seniors
            </Button>
          )}
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              resetRegisterForm()
              setIsRegisterOpen(true)
            }}
          >
            <Plus className="w-4 h-4" />
            Register Senior
          </Button>
        </div>
      </div>

      {/* Notifications Banner */}
      {notification && (
        <div
          className={`p-3.5 rounded-xl border flex items-center gap-2 text-xs font-semibold ${
            notification.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-800 dark:text-red-300'
          }`}
        >
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {firestoreError && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>Sync Notice: {firestoreError}</span>
        </div>
      )}

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by name, contact, phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-background border border-input rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={() => setFilterStatus('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              filterStatus === 'all'
                ? 'bg-primary text-primary-foreground font-semibold'
                : 'bg-secondary text-secondary-foreground hover:bg-muted'
            }`}
          >
            All ({elderlyList.length})
          </button>
          <button
            onClick={() => setFilterStatus('active')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              filterStatus === 'active'
                ? 'bg-primary text-primary-foreground font-semibold'
                : 'bg-secondary text-secondary-foreground hover:bg-muted'
            }`}
          >
            Active QR ({elderlyList.filter((e) => e.qrStatus === 'active').length})
          </button>
          <button
            onClick={() => setFilterStatus('deactivated')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              filterStatus === 'deactivated'
                ? 'bg-primary text-primary-foreground font-semibold'
                : 'bg-secondary text-secondary-foreground hover:bg-muted'
            }`}
          >
            Deactivated ({elderlyList.filter((e) => e.qrStatus === 'deactivated').length})
          </button>
        </div>
      </div>

      {/* Loading Skeletons */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-64 rounded-xl border border-border bg-card p-6 animate-pulse space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-muted" />
                <div className="space-y-2 flex-1">
                  <div className="h-4 bg-muted rounded w-3/4" />
                  <div className="h-3 bg-muted rounded w-1/2" />
                </div>
              </div>
              <div className="h-20 bg-muted/50 rounded-lg" />
              <div className="h-8 bg-muted rounded" />
            </div>
          ))}
        </div>
      ) : filteredList.length === 0 ? (
        <EmptyState
          icon={<User className="w-6 h-6" />}
          title="No registered seniors found"
          description={
            searchQuery
              ? `No records match "${searchQuery}". Try clearing search filters.`
              : 'Your elderly registry is currently empty. Add your first senior or load starter samples.'
          }
          actionLabel="Register First Senior"
          onAction={() => setIsRegisterOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredList.map((elderly) => (
            <ElderlyCard
              key={elderly.id}
              elderly={elderly}
              onView={(p) => setSelectedProfile(p)}
              onViewQr={(p) => {
                setIsNewRegistrationQr(false)
                setQrModalProfile(p)
              }}
              onEdit={(p) => setEditingProfile(p)}
              onArchive={handleArchive}
              onRestore={handleRestore}
              onDelete={(p) => setDeletingProfile(p)}
            />
          ))}
        </div>
      )}

      {/* Registration Modal */}
      <Modal
        isOpen={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        title="Register New Senior"
        description="Creates private caregiver record and generates a cryptographically secure public assistance QR code."
        maxWidth="lg"
      >
        <form onSubmit={handleRegisterSubmit(onRegisterSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name *"
              placeholder="e.g. Lourdes Santos"
              error={registerErrors.fullName?.message}
              {...registerField('fullName')}
            />
            <Input
              label="Date of Birth *"
              type="date"
              error={registerErrors.dateOfBirth?.message}
              {...registerField('dateOfBirth')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="register-gender" className="block text-sm font-medium text-foreground mb-1.5">Gender *</label>
              <select
                id="register-gender"
                className="flex min-h-[44px] w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...registerField('gender')}
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <Input
              label="Photo URL (Optional)"
              placeholder="https://example.com/photo.jpg"
              error={registerErrors.photoUrl?.message}
              helperText="Leave empty to use automatic initials placeholder"
              {...registerField('photoUrl')}
            />
          </div>

          {/* Confidential Address */}
          <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <Lock className="w-3.5 h-3.5" />
              Private Caregiver Record (Confidential)
            </div>
            <Input
              label="Home / Care Home Address *"
              placeholder="e.g. 124 Rizal St., San Jose, Bulacan"
              error={registerErrors.privateAddress?.message}
              helperText="This address is NEVER shown on the public QR scan page."
              {...registerField('privateAddress')}
            />
          </div>

          {/* Emergency Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Emergency Contact Name *"
              placeholder="e.g. Maria Santos (Daughter)"
              error={registerErrors.emergencyContactName?.message}
              {...registerField('emergencyContactName')}
            />
            <Input
              label="Emergency Contact Phone *"
              placeholder="e.g. +63 917 123 4567"
              error={registerErrors.emergencyContactPhone?.message}
              helperText="Displayed for finders on the public assistance page."
              {...registerField('emergencyContactPhone')}
            />
          </div>

          <Textarea
            label="Assistance Instructions for Finders *"
            placeholder="e.g. Speaks Tagalog. Gets confused in crowds. Please speak gently and contact daughter immediately."
            rows={2}
            error={registerErrors.assistanceInstructions?.message}
            helperText="Publicly visible to someone who scans the QR bracelet."
            {...registerField('assistanceInstructions')}
          />

          <Textarea
            label="Caregiver Safety & Medical Notes (Private)"
            placeholder="e.g. Diabetic, hard of hearing, carries medications in pouch."
            rows={2}
            error={registerErrors.safetyNotes?.message}
            {...registerField('safetyNotes')}
          />

          <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsRegisterOpen(false)}
              disabled={isRegisterSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isRegisterSubmitting}>
              Save and Generate QR Bracelet
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Profile Modal */}
      {editingProfile && (
        <Modal
          isOpen={Boolean(editingProfile)}
          onClose={() => setEditingProfile(null)}
          title={`Edit Profile: ${editingProfile.fullName}`}
          description="Updates private record and synchronizes public assistance data."
          maxWidth="lg"
        >
          <form onSubmit={handleEditSubmit(onEditSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Full Name *"
                error={editErrors.fullName?.message}
                {...editField('fullName')}
              />
              <Input
                label="Date of Birth *"
                type="date"
                error={editErrors.dateOfBirth?.message}
                {...editField('dateOfBirth')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="edit-gender" className="block text-sm font-medium text-foreground mb-1.5">Gender *</label>
                <select
                  id="edit-gender"
                  className="flex min-h-[44px] w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...editField('gender')}
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <Input
                label="Photo URL (Optional)"
                error={editErrors.photoUrl?.message}
                {...editField('photoUrl')}
              />
            </div>

            <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                <Lock className="w-3.5 h-3.5" />
                Confidential Caregiver Address
              </div>
              <Input
                label="Home Address *"
                error={editErrors.privateAddress?.message}
                {...editField('privateAddress')}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Emergency Contact Name *"
                error={editErrors.emergencyContactName?.message}
                {...editField('emergencyContactName')}
              />
              <Input
                label="Emergency Contact Phone *"
                error={editErrors.emergencyContactPhone?.message}
                {...editField('emergencyContactPhone')}
              />
            </div>

            <Textarea
              label="Assistance Instructions for Finders *"
              rows={2}
              error={editErrors.assistanceInstructions?.message}
              {...editField('assistanceInstructions')}
            />

            <Textarea
              label="Caregiver Safety Notes (Private)"
              rows={2}
              error={editErrors.safetyNotes?.message}
              {...editField('safetyNotes')}
            />

            <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingProfile(null)}
                disabled={isEditSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" isLoading={isEditSubmitting}>
                Save Changes
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Detailed Profile View Modal */}
      {selectedProfile && (
        <Modal
          isOpen={Boolean(selectedProfile)}
          onClose={() => setSelectedProfile(null)}
          title={`Profile: ${selectedProfile.fullName}`}
          description={`Registered on ${new Date(selectedProfile.createdAt).toLocaleDateString()}`}
          maxWidth="lg"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-4 p-4 rounded-xl bg-muted/30 border border-border">
              {selectedProfile.photoUrl ? (
                <img
                  src={selectedProfile.photoUrl}
                  alt={selectedProfile.fullName}
                  className="w-16 h-16 rounded-full object-cover border-2 border-primary"
                />
              ) : (
                <div className="w-16 h-16 rounded-full bg-primary/20 text-primary flex items-center justify-center font-bold text-xl">
                  {selectedProfile.fullName.charAt(0)}
                </div>
              )}
              <div>
                <h3 className="text-lg font-bold text-foreground">{selectedProfile.fullName}</h3>
                <p className="text-xs text-muted-foreground">
                  {calculateAge(selectedProfile.dateOfBirth)} years old &bull; {selectedProfile.gender} &bull; Born{' '}
                  {selectedProfile.dateOfBirth}
                </p>
                <div className="mt-1.5 flex items-center gap-2">
                  <Badge variant={selectedProfile.qrStatus} />
                  <span className="text-[11px] font-mono text-muted-foreground">
                    Token: {selectedProfile.qrToken.slice(0, 16)}...
                  </span>
                </div>
              </div>
            </div>

            {/* Publicly Visible Information */}
            <div className="p-3.5 rounded-xl border border-border space-y-2">
              <span className="text-xs font-bold text-primary flex items-center gap-1.5">
                <HeartHandshake className="w-4 h-4" />
                Public Assistance Data (Visible to Finders)
              </span>
              <div className="text-xs space-y-1">
                <p>
                  <strong>Contact:</strong> {selectedProfile.emergencyContactName} (
                  <a
                    href={`tel:${selectedProfile.emergencyContactPhone}`}
                    className="text-primary underline font-mono"
                  >
                    {selectedProfile.emergencyContactPhone}
                  </a>
                  )
                </p>
                <p>
                  <strong>Instructions:</strong> {selectedProfile.assistanceInstructions}
                </p>
              </div>
            </div>

            {/* Confidential Caregiver Records */}
            <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-900 bg-amber-50/40 dark:bg-amber-950/20 space-y-2">
              <span className="text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                <Lock className="w-4 h-4" />
                Confidential Records (Caregiver Access Only)
              </span>
              <div className="text-xs space-y-1.5 text-foreground">
                <p>
                  <strong>Private Address:</strong> {selectedProfile.privateAddress}
                </p>
                {selectedProfile.safetyNotes && (
                  <p>
                    <strong>Medical / Safety Notes:</strong> {selectedProfile.safetyNotes}
                  </p>
                )}
              </div>
            </div>

            {/* Scannable Emergency QR Preview */}
            <div className="p-3.5 rounded-xl border border-border bg-muted/20 flex flex-col sm:flex-row items-center gap-4">
              <div className="p-2.5 bg-white rounded-lg border border-border shrink-0 shadow-2xs">
                <QRCodeSVG
                  value={getEffectivePublicUrl(selectedProfile.qrToken, selectedProfile)}
                  size={95}
                  level="H"
                />
              </div>
              <div className="space-y-1.5 text-xs w-full min-w-0">
                <span className="font-bold text-foreground flex items-center gap-1.5">
                  <QrCode className="w-3.5 h-3.5 text-primary" />
                  Emergency QR Bracelet
                </span>
                <p className="text-muted-foreground text-[11px] leading-relaxed">
                  Scannable by any mobile camera or public finder to show immediate assistance instructions and emergency contact info.
                </p>
                <div className="pt-1 flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs h-7 px-2.5"
                    onClick={() => {
                      const p = selectedProfile
                      setSelectedProfile(null)
                      setIsNewRegistrationQr(false)
                      setQrModalProfile(p)
                    }}
                  >
                    View QR Details & Export
                  </Button>
                  <Link to={`/s/${selectedProfile.qrToken}`} target="_blank" rel="noopener noreferrer">
                    <Button size="sm" variant="outline" className="text-xs h-7 px-2.5 text-primary hover:text-primary">
                      Test Scan
                    </Button>
                  </Link>
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-border flex items-center justify-between">
              <Link to={`/qr?search=${encodeURIComponent(selectedProfile.fullName)}`}>
                <Button size="sm" variant="outline">
                  <QrCode className="w-3.5 h-3.5 mr-1 text-primary" />
                  Manage on QR Page
                </Button>
              </Link>
              <Button size="sm" variant="secondary" onClick={() => setSelectedProfile(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Emergency QR Modal */}
      <ElderlyQrModal
        profile={qrModalProfile}
        isOpen={Boolean(qrModalProfile)}
        onClose={() => {
          setQrModalProfile(null)
          setIsNewRegistrationQr(false)
        }}
        isNewRegistration={isNewRegistrationQr}
      />

      {/* Delete / Archive Confirmation Modal */}
      {deletingProfile && (
        <Modal
          isOpen={Boolean(deletingProfile)}
          onClose={() => setDeletingProfile(null)}
          title={`Manage Senior Record`}
          description={`Choose how you want to handle ${deletingProfile.fullName}'s profile.`}
          maxWidth="md"
        >
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <span className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4 text-amber-600" />
                Recommended: Archive Instead of Delete
              </span>
              <p className="leading-relaxed">
                Archiving deactivates the senior's QR bracelet so public finders can no longer access active details, while safely preserving their confidential medical notes and registry history.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" size="sm" className="w-full sm:w-auto" onClick={() => setDeletingProfile(null)}>
                Cancel
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="w-full sm:w-auto text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800"
                onClick={() => {
                  handleArchive(deletingProfile)
                  setDeletingProfile(null)
                }}
              >
                <Archive className="w-3.5 h-3.5 mr-1" />
                Archive & Deactivate
              </Button>
              <Button variant="destructive" size="sm" className="w-full sm:w-auto" onClick={confirmDelete}>
                <Trash2 className="w-3.5 h-3.5 mr-1" />
                Delete Permanently
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
