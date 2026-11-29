import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Search,
  Plus,
  Phone,
  QrCode,
  Eye,
  Lock,
  User,
  HeartHandshake,
  CheckCircle2,
  Edit2,
  Trash2,
  AlertCircle,
  Database,
  Sparkles,
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { EmptyState } from '../../components/ui/EmptyState'
import { useAuth } from '../../context/AuthContext'
import {
  subscribeToElderlyList,
  createElderlyProfile,
  updateElderlyProfile,
  deleteElderlyProfile,
} from '../../services/elderly/elderlyService'
import { generateSecureQrToken } from '../../services/qr/qrService'
import { MOCK_ELDERLY_PROFILES } from '../../utils/mockData'
import { elderlyFormSchema, type ElderlyFormData } from '../../schemas/elderlySchema'
import type { ElderlyProfile } from '../../types'

export function ElderlyListPage() {
  const { user } = useAuth()
  const [elderlyList, setElderlyList] = useState<ElderlyProfile[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [firestoreError, setFirestoreError] = useState<string | null>(null)

  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'deactivated'>('all')

  // Modals state
  const [isRegisterOpen, setIsRegisterOpen] = useState(false)
  const [editingProfile, setEditingProfile] = useState<ElderlyProfile | null>(null)
  const [selectedProfile, setSelectedProfile] = useState<ElderlyProfile | null>(null)
  const [deletingProfile, setDeletingProfile] = useState<ElderlyProfile | null>(null)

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
    setIsLoading(true)
    setFirestoreError(null)

    const unsubscribe = subscribeToElderlyList(
      (profiles) => {
        setElderlyList(profiles)
        setIsLoading(false)
      },
      (error) => {
        setFirestoreError(error.message || 'Failed to sync with Firestore.')
        setIsLoading(false)
      },
    )

    return () => unsubscribe()
  }, [])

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

  // Calculate age helper
  const calculateAge = (dob: string) => {
    if (!dob) return 0
    const birthDate = new Date(dob)
    const diff = Date.now() - birthDate.getTime()
    const ageDate = new Date(diff)
    return Math.abs(ageDate.getUTCFullYear() - 1970)
  }

  // Handle registration submission to Firestore
  const onRegisterSubmit = async (data: ElderlyFormData) => {
    try {
      const qrToken = generateSecureQrToken()

      await createElderlyProfile({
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

      resetRegisterForm()
      setIsRegisterOpen(false)
      setNotification({
        type: 'success',
        message: `Registered ${data.fullName} in Firestore. Emergency QR is now active.`,
      })
      setTimeout(() => setNotification(null), 4500)
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to save to Firestore.'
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
      setTimeout(() => setNotification(null), 4500)
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to update in Firestore.'
      setNotification({ type: 'error', message: errorMsg })
    }
  }

  // Handle deletion
  const confirmDelete = async () => {
    if (!deletingProfile) return
    try {
      await deleteElderlyProfile(deletingProfile.id, deletingProfile.qrToken)
      setDeletingProfile(null)
      setNotification({
        type: 'success',
        message: `Archived profile for ${deletingProfile.fullName} and revoked public QR token.`,
      })
      setTimeout(() => setNotification(null), 4500)
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to delete record.'
      setNotification({ type: 'error', message: errorMsg })
    }
  }

  // Quick Seed Sample Data to Firestore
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
        message: 'Successfully seeded 4 sample senior profiles to Cloud Firestore!',
      })
      setTimeout(() => setNotification(null), 4500)
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to seed sample seniors.'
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
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            Elderly Registry
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 font-semibold inline-flex items-center gap-1">
              <Database className="w-3 h-3" /> Live Firestore
            </span>
          </h1>
          <p className="text-sm text-muted-foreground">
            Manage senior profiles, emergency contact records, and identification bracelets.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {elderlyList.length === 0 && !isLoading && (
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
          <Button variant="primary" size="md" onClick={() => setIsRegisterOpen(true)}>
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
          <span>Firestore Sync Warning: {firestoreError}</span>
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
              : 'Your Firestore registry is currently empty. Add your first senior or load starter samples.'
          }
          actionLabel="Register First Senior"
          onAction={() => setIsRegisterOpen(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredList.map((elderly) => {
            const age = calculateAge(elderly.dateOfBirth)
            return (
              <Card
                key={elderly.id}
                className="flex flex-col justify-between hover:shadow-md transition-shadow border-border"
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {elderly.photoUrl ? (
                        <img
                          src={elderly.photoUrl}
                          alt={elderly.fullName}
                          className="w-12 h-12 rounded-full object-cover border-2 border-primary/20 shadow-xs"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-base border border-primary/20">
                          {elderly.fullName.charAt(0)}
                        </div>
                      )}
                      <div>
                        <CardTitle className="text-base font-semibold">{elderly.fullName}</CardTitle>
                        <p className="text-xs text-muted-foreground">
                          {age > 0 ? `${age} years old` : 'Age unrecorded'} &bull; {elderly.gender}
                        </p>
                      </div>
                    </div>
                    <Badge variant={elderly.qrStatus} />
                  </div>
                </CardHeader>

                <CardContent className="space-y-3 pb-4">
                  {/* Emergency Contact */}
                  <div className="rounded-lg bg-muted/40 p-2.5 border border-border/60 text-xs space-y-1">
                    <span className="text-muted-foreground font-medium block">Emergency Contact</span>
                    <p className="font-semibold text-foreground truncate">{elderly.emergencyContactName}</p>
                    <a
                      href={`tel:${elderly.emergencyContactPhone}`}
                      className="inline-flex items-center gap-1.5 text-primary font-mono text-[11px] hover:underline"
                    >
                      <Phone className="w-3 h-3" />
                      {elderly.emergencyContactPhone}
                    </a>
                  </div>

                  {/* Assistance Preview */}
                  <div className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground block mb-0.5">Assistance Notes:</span>
                    <p className="line-clamp-2 italic leading-relaxed">
                      &quot;{elderly.assistanceInstructions}&quot;
                    </p>
                  </div>
                </CardContent>

                {/* Card Actions */}
                <div className="flex items-center justify-between border-t border-border px-4 py-3 bg-muted/10 mt-auto">
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs h-8 px-2"
                      onClick={() => setSelectedProfile(elderly)}
                      title="View Details"
                    >
                      <Eye className="w-3.5 h-3.5 mr-1" />
                      View
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs h-8 px-2 text-muted-foreground hover:text-foreground"
                      onClick={() => setEditingProfile(elderly)}
                      title="Edit Profile"
                    >
                      <Edit2 className="w-3.5 h-3.5 mr-1" />
                      Edit
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    <Link to="/qr">
                      <Button variant="outline" size="sm" className="text-xs h-8 px-2.5">
                        <QrCode className="w-3.5 h-3.5 mr-1 text-primary" />
                        QR
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs h-8 px-2 text-muted-foreground hover:text-destructive"
                      onClick={() => setDeletingProfile(elderly)}
                      title="Archive or Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}

      {/* Registration Modal */}
      <Modal
        isOpen={isRegisterOpen}
        onClose={() => setIsRegisterOpen(false)}
        title="Register Senior in Cloud Firestore"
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
              Save to Firestore & Generate QR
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
          description="Updates private record and synchronizes public assistance data in Firestore."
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
                Save Changes to Firestore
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

            <div className="pt-2 border-t border-border flex items-center justify-between">
              <Link to="/qr">
                <Button size="sm" variant="outline">
                  <QrCode className="w-3.5 h-3.5 mr-1 text-primary" />
                  View QR Details
                </Button>
              </Link>
              <Button size="sm" variant="secondary" onClick={() => setSelectedProfile(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* Delete / Archive Confirmation Modal */}
      {deletingProfile && (
        <Modal
          isOpen={Boolean(deletingProfile)}
          onClose={() => setDeletingProfile(null)}
          title={`Archive Senior Profile`}
          description={`Are you sure you want to remove ${deletingProfile.fullName}?`}
          maxWidth="sm"
        >
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground leading-relaxed">
              This will remove the senior from your registry and revoke the public emergency QR token. Anyone
              scanning this QR bracelet in the future will no longer be directed to active contact info.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" size="sm" onClick={() => setDeletingProfile(null)}>
                Cancel
              </Button>
              <Button variant="destructive" size="sm" onClick={confirmDelete}>
                Confirm Archive
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
