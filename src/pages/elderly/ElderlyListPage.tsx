import { useState } from 'react'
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
} from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Input, Textarea } from '../../components/ui/Input'
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card'
import { Badge } from '../../components/ui/Badge'
import { Modal } from '../../components/ui/Modal'
import { EmptyState } from '../../components/ui/EmptyState'
import { MOCK_ELDERLY_PROFILES } from '../../utils/mockData'
import { elderlyFormSchema, type ElderlyFormData } from '../../schemas/elderlySchema'
import type { ElderlyProfile } from '../../types'

export function ElderlyListPage() {
  const [elderlyList, setElderlyList] = useState<ElderlyProfile[]>(MOCK_ELDERLY_PROFILES)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'deactivated'>('all')
  const [isRegisterOpen, setIsRegisterOpen] = useState(false)
  const [selectedProfile, setSelectedProfile] = useState<ElderlyProfile | null>(null)
  const [registerSuccessMsg, setRegisterSuccessMsg] = useState('')

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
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

  // Filter and search logic
  const filteredList = elderlyList.filter((item) => {
    const matchesSearch =
      item.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.emergencyContactName.toLowerCase().includes(searchQuery.toLowerCase())
    const matchesStatus =
      filterStatus === 'all' ? true : item.qrStatus === filterStatus
    return matchesSearch && matchesStatus
  })

  // Calculate age helper
  const calculateAge = (dob: string) => {
    const birthDate = new Date(dob)
    const diff = Date.now() - birthDate.getTime()
    const ageDate = new Date(diff)
    return Math.abs(ageDate.getUTCFullYear() - 1970)
  }

  // Handle registration
  const onRegisterSubmit = (data: ElderlyFormData) => {
    // Generate an unguessable mock token for Phase 1
    const generatedToken = `st-tok-${crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).substring(2, 15)}`

    const newProfile: ElderlyProfile = {
      id: `eld-${Date.now().toString().slice(-4)}`,
      fullName: data.fullName,
      dateOfBirth: data.dateOfBirth,
      gender: data.gender,
      photoUrl: data.photoUrl || undefined,
      privateAddress: data.privateAddress,
      emergencyContactName: data.emergencyContactName,
      emergencyContactPhone: data.emergencyContactPhone,
      assistanceInstructions: data.assistanceInstructions,
      safetyNotes: data.safetyNotes,
      qrToken: generatedToken,
      qrStatus: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    setElderlyList([newProfile, ...elderlyList])
    reset()
    setIsRegisterOpen(false)
    setRegisterSuccessMsg(`Successfully registered ${newProfile.fullName} with active QR token.`)
    setTimeout(() => setRegisterSuccessMsg(''), 4000)
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header & Primary Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-border">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Elderly Registry</h1>
          <p className="text-sm text-muted-foreground">
            Manage senior profiles, emergency contact records, and identification bracelets.
          </p>
        </div>
        <Button variant="primary" size="md" onClick={() => setIsRegisterOpen(true)}>
          <Plus className="w-4 h-4" />
          Register New Senior
        </Button>
      </div>

      {/* Success Notification Banner */}
      {registerSuccessMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          {registerSuccessMsg}
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card p-3 rounded-xl border border-border shadow-2xs">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by name or contact..."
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

      {/* Elderly Profile Cards Grid */}
      {filteredList.length === 0 ? (
        <EmptyState
          icon={<User className="w-6 h-6" />}
          title="No registered seniors found"
          description={
            searchQuery
              ? `No records match "${searchQuery}". Try clearing search filters.`
              : 'Start by registering your first senior to generate an emergency QR bracelet.'
          }
          actionLabel="Register Senior"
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
                          {age} years old &bull; {elderly.gender}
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
                <div className="flex items-center justify-between border-t border-border px-6 py-3 bg-muted/10 mt-auto">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs"
                    onClick={() => setSelectedProfile(elderly)}
                  >
                    <Eye className="w-3.5 h-3.5 mr-1" />
                    Details
                  </Button>

                  <Link to="/qr">
                    <Button variant="outline" size="sm" className="text-xs">
                      <QrCode className="w-3.5 h-3.5 mr-1 text-primary" />
                      QR Bracelet
                    </Button>
                  </Link>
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
        title="Register New Senior"
        description="Add a senior record to issue an emergency QR identification bracelet."
        maxWidth="lg"
      >
        <form onSubmit={handleSubmit(onRegisterSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Full Name *"
              placeholder="e.g. Lourdes Santos"
              error={errors.fullName?.message}
              {...register('fullName')}
            />
            <Input
              label="Date of Birth *"
              type="date"
              error={errors.dateOfBirth?.message}
              {...register('dateOfBirth')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1.5">Gender *</label>
              <select
                className="flex min-h-[44px] w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...register('gender')}
              >
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <Input
              label="Photo URL (Optional)"
              placeholder="https://example.com/photo.jpg"
              error={errors.photoUrl?.message}
              helperText="Leave empty to use automatic initials placeholder"
              {...register('photoUrl')}
            />
          </div>

          {/* Confidential Address */}
          <div className="p-3 rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
              <Lock className="w-3.5 h-3.5" />
              Private Caregiver Record (Confidential)
            </div>
            <Input
              label="Home / Facility Address *"
              placeholder="e.g. 124 Rizal St., San Jose, Bulacan"
              error={errors.privateAddress?.message}
              helperText="This address is NEVER shown on the public QR scan page."
              {...register('privateAddress')}
            />
          </div>

          {/* Emergency Contact */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Emergency Contact Name *"
              placeholder="e.g. Maria Santos (Daughter)"
              error={errors.emergencyContactName?.message}
              {...register('emergencyContactName')}
            />
            <Input
              label="Emergency Contact Phone *"
              placeholder="e.g. +63 917 123 4567"
              error={errors.emergencyContactPhone?.message}
              helperText="Displayed for finders on the public assistance page."
              {...register('emergencyContactPhone')}
            />
          </div>

          <Textarea
            label="Assistance Instructions for Finders *"
            placeholder="e.g. Speaks Tagalog. Gets anxious in crowds. Please speak gently and contact daughter immediately."
            rows={2}
            error={errors.assistanceInstructions?.message}
            helperText="Publicly visible to someone who scans the QR bracelet."
            {...register('assistanceInstructions')}
          />

          <Textarea
            label="Caregiver Safety & Medical Notes (Private)"
            placeholder="e.g. Diabetic, hard of hearing, carries medications in bag."
            rows={2}
            error={errors.safetyNotes?.message}
            {...register('safetyNotes')}
          />

          <div className="pt-3 border-t border-border flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsRegisterOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" isLoading={isSubmitting}>
              Save and Generate QR Bracelet
            </Button>
          </div>
        </form>
      </Modal>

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
    </div>
  )
}
