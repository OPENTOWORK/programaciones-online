import type { AppIconName } from '@/constants/icons';
import type { SessionSchedule } from '@/lib/sessionSchedule';
import type { StandardVenueId } from '@/lib/standardVenues';

export type FitnessLevel = 'principiante' | 'intermedio' | 'avanzado';
export type ProgramGoal = 'fuerza' | 'hipertrofia' | 'pérdida de grasa' | 'rendimiento' | 'movilidad';
export type ProgramDuration = '4 semanas' | '8 semanas' | '12 semanas' | 'Por definir';
export type ProgramStatus = 'disponible' | 'activa' | 'bloqueada' | 'personalizada';
export type ProgramCategory =
  | 'standard'
  | 'hype'
  | 'personalized'
  | 'nutrition'
  | 'home_training'
  | 'gym_training';
export type UserRole = 'atleta' | 'entrenador' | 'administrador' | 'gimnasio';

export type ExerciseMetricType = 'reps' | 'rir' | 'cal' | 'lbs';

export interface Exercise {
  id: string;
  name: string;
  sets: number;
  reps: string;
  rest: string;
  notes?: string;
  metricType?: ExerciseMetricType;
  maleTarget?: string;
  femaleTarget?: string;
  aimharderEjerId?: number;
  youtubeVideoId?: string;
}

export interface Workout {
  id: string;
  programId: string;
  weekNumber: number;
  dayLabel: string;
  name: string;
  estimatedDuration: string;
  warmup: string;
  main: string;
  core?: string;
  cooldown: string;
  exercises: Exercise[];
  workoutDate?: string;
  schedule?: SessionSchedule;
}

export interface ProgramWeek {
  id: string;
  number: number;
  title: string;
  sessionIds: string[];
}

export interface Program {
  id: string;
  name: string;
  planId?: string;
  category: ProgramCategory;
  /** Solo para el plan Estándar: espacio donde se publica la programación. */
  standardVenue?: StandardVenueId;
  level: FitnessLevel;
  duration: ProgramDuration;
  goal?: ProgramGoal;
  sessionsPerWeek: number;
  status: ProgramStatus;
  icon: AppIconName;
  description: string;
  equipment: string[];
  trainingDays: string[];
  weeks: ProgramWeek[];
  /** Nº de sesiones en catálogo; sirve para preferir la programación real frente a duplicados vacíos. */
  catalogSessionCount?: number;
  /** Precio de venta en catálogo Estándar (solo UI). */
  catalogPrice?: string;
  /** Etiqueta de familia en catálogo, p. ej. Push / Pull / Skills. */
  catalogNameTag?: string;
  /** Público al que va dirigida la programación en catálogo. */
  catalogDesignedFor?: string;
  /** Monitor que lleva la programación en catálogo. */
  catalogMonitor?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role?: UserRole;
  fitnessLevel?: FitnessLevel;
  mainGoal?: ProgramGoal;
  height?: number;
  weight?: number;
  injuries?: string;
  bmi?: number;
  currentProgramId?: string;
  currentProgram?: UserActiveProgram;
  currentPrograms?: UserActiveProgram[];
  avatarInitials: string;
}

export interface UserActiveProgram {
  id: string;
  name: string;
  duration: string;
  sessionsPerWeek: number;
  icon?: string;
}

export interface SavedMetcon {
  id: string;
  userId: string;
  workoutId: string;
  programId: string;
  workoutName: string;
  programName?: string;
  savedAt: string;
}

export interface WorkoutLogResult {
  id: string;
  name: string;
  summary: string;
}

export interface WorkoutLog {
  id: string;
  workoutId: string;
  workoutName: string;
  completedAt: string;
  duration: string;
  completedCount?: number;
  results?: WorkoutLogResult[];
}

export interface ProgressData {
  weeklyCompleted: number;
  weeklyTarget: number;
  monthlyCompleted: number;
  monthlyTarget: number;
  streak: number;
  totalSessions: number;
  history: WorkoutLog[];
  motivationalStatus: string;
}

export interface TrainerMessage {
  id: string;
  sender: 'user' | 'trainer';
  text: string;
  timestamp: string;
  /** Los mensajes originados en un feedback del entrenador se marcan para diferenciarlos en el chat. */
  origin?: 'chat' | 'feedback';
  feedbackId?: string;
  sessionLogId?: string;
  scheduledDate?: string;
  attachments?: TrainerChatAttachment[];
  authorId?: string;
  authorLabel?: string;
}

export interface AthleteAlertSummary {
  chatCount: number;
  sessionCount: number;
  intakeChanged: boolean;
  total: number;
  chatActivityCount?: number;
  sessionActivityCount?: number;
  intakeCompleted?: boolean;
  lastChatAt?: string;
  lastSessionAt?: string;
  lastSessionLogId?: string;
  lastSessionName?: string;
  lastIntakeAt?: string;
}

export type TrainerFeedbackAttachmentKind = 'video' | 'audio';

export type ChatAttachmentKind = TrainerFeedbackAttachmentKind | 'image' | 'file' | 'gif';

export interface TrainerFeedbackAttachment {
  id: string;
  feedbackId: string;
  kind: TrainerFeedbackAttachmentKind;
  fileName: string;
  mimeType: string;
  url: string;
  durationSeconds?: number;
  createdAt: string;
}

export interface TrainerChatAttachment {
  id: string;
  messageId: string;
  kind: ChatAttachmentKind;
  fileName: string;
  mimeType: string;
  url: string;
  durationSeconds?: number;
  createdAt: string;
}

export interface TrainerAthleteFeedback {
  id: string;
  trainerId: string;
  /** Entrenador que lo envió. El feedback es común a todo el equipo. */
  trainerName?: string;
  athleteId: string;
  /** Registro de sesión al que responde este feedback, si aplica. */
  sessionLogId?: string;
  message: string;
  createdAt: string;
  updatedAt: string;
  attachments: TrainerFeedbackAttachment[];
}

/** Una cita queda propuesta hasta que la confirma la parte que no la creó. */
export type AppointmentStatus = 'pending' | 'confirmed' | 'cancelled';

export interface Appointment {
  id: string;
  athleteId: string;
  athleteName?: string;
  /** Sin entrenador mientras es una petición del atleta: lo reclama quien la confirma. */
  trainerId?: string;
  trainerName?: string;
  createdBy: string;
  title: string;
  notes?: string;
  /** Inicio en ISO. La duración vive aparte para poder pintar el hueco en el calendario. */
  startsAt: string;
  durationMinutes: number;
  meetingUrl?: string;
  status: AppointmentStatus;
  cancelledBy?: string;
  createdAt: string;
  updatedAt: string;
}

/** Hueco de entrenamiento a domicilio: libre, reservado o cancelado. */
export type HomeTrainingSlotStatus = 'open' | 'booked' | 'cancelled';

export interface HomeTrainingSlot {
  id: string;
  trainerId: string;
  trainerName?: string;
  createdBy: string;
  title: string;
  notes?: string;
  startsAt: string;
  durationMinutes: number;
  athleteId?: string;
  athleteName?: string;
  status: HomeTrainingSlotStatus;
  cancelledBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AthleteSummary {
  id: string;
  name: string;
  email: string;
  fitnessLevel?: FitnessLevel;
  mainGoal?: ProgramGoal;
  height?: number;
  weight?: number;
  injuries?: string;
  avatarInitials: string;
  /** Fecha de alta de la cuenta. */
  registeredAt?: string;
  currentProgramName?: string;
  alerts?: AthleteAlertSummary;
  /** Rol actual en la app. Solo se rellena donde puede diferir de 'atleta' (tablero CRM). */
  role?: UserRole;
  /** Ficha CRM del gimnasio cuando el atleta proviene de gym_members. */
  gymMemberId?: string;
  /** Entrenador dueño de la ficha (columna Cliente cedido, solo administrador). */
  assignedTrainerId?: string;
  assignedTrainerName?: string;
  /** @deprecated Use alerts instead. */
  unansweredCount?: number;
}

export type AthletePlanType = 'personalized' | 'nutrition' | 'home_training' | 'gym_training';

export type NutritionWeekDay =
  | 'lunes'
  | 'martes'
  | 'miercoles'
  | 'jueves'
  | 'viernes'
  | 'sabado'
  | 'domingo';

export interface NutritionFoodItem {
  id: string;
  name: string;
  quantity: string;
  notes?: string;
}

export interface NutritionMeal {
  id: string;
  name: string;
  time?: string;
  day?: NutritionWeekDay;
  items: NutritionFoodItem[];
}

export interface NutritionMacros {
  calories?: string;
  protein?: string;
  carbs?: string;
  fat?: string;
}

export interface NutritionPlanData {
  macros?: NutritionMacros;
  meals: NutritionMeal[];
  hydration?: string;
  supplements?: string;
  notes?: string;
}

export interface AthletePlan {
  id: string;
  athleteId: string;
  athleteName?: string;
  trainerId: string;
  planType: AthletePlanType;
  title: string;
  content: string;
  planGroupId?: string;
  sessionNumber?: number;
  nutritionData?: NutritionPlanData;
  createdAt: string;
  pdfFileName?: string;
  pdfUrl?: string;
}

export type CrmStageSystemKey = 'ceded_client' | 'gyms';

export interface CrmStage {
  id: string;
  name: string;
  position: number;
  /** Si está definido, mover un lead a esta columna le asigna ese rol en la app. */
  roleSlug?: UserRole;
  /** Columna de sistema: no dispara cambio de rol ni se puede gestionar como el resto. */
  systemKey?: CrmStageSystemKey;
}

export interface CrmLeadPosition {
  stageId: string;
  position: number;
}

export type CrmActivityKind = 'note' | 'stage_change' | 'plan_assigned' | 'message_sent';

export interface CrmActivityEntry {
  id: string;
  kind: CrmActivityKind;
  message: string;
  createdAt: string;
  /** Entrenador que la registró. El historial es común a todo el equipo. */
  trainerName?: string;
}

export type IntakeTrainingPlace = 'gimnasio' | 'casa' | 'ambas';

export const INTAKE_GOAL_OPTIONS = [
  'Pérdida de peso',
  'Ganancia de masa muscular',
  'Mejorar resistencia cardiovascular',
  'Tonificar',
  'Aumentar flexibilidad',
  'Aumento de fuerza',
  'Rehabilitación o prevención de lesiones',
] as const;

export type IntakeGoal = (typeof INTAKE_GOAL_OPTIONS)[number];

export interface AthleteIntakeForm {
  goals: string[];
  goalsOther?: string;
  experience?: string;
  trainingPlace?: IntakeTrainingPlace;
  equipment?: string;
  availability?: string;
  pushupsReps?: number;
  squatsReps?: number;
  pullupsReps?: number;
  hasInjuries?: boolean;
  injuriesDetail?: string;
  takesMedication?: boolean;
  hadSurgery?: boolean;
  hasMedicalCondition?: boolean;
  completedAt?: string;
  updatedAt?: string;
}

export type DietaryPreference = 'omnivora' | 'vegetariana' | 'vegana' | 'pescetariana' | 'otra';

/** Preferencias para el nutricionista. Se guardan aparte de los datos físicos. */
export interface NutritionProfile {
  dietaryPreference?: DietaryPreference;
  foodAllergies: string[];
  foodIntolerances: string[];
  excludedFoods: string[];
  mealsPerDay?: number;
  nutritionNotes?: string;
}

/** Preferencias para el preparador físico. Se guardan aparte de los datos físicos. */
export interface TrainingProfile {
  /** Reutiliza `"Perfil".nivel`. */
  trainingExperience?: FitnessLevel;
  trainingDaysPerWeek?: number;
  preferredTrainingDays: string[];
  sessionDurationMinutes?: number;
  /** Reutiliza `"Perfil".lesiones`. */
  injuriesOrLimitations?: string;
  trainingNotes?: string;
}

export interface ActiveProgramSummary {
  program: Program;
  nextWorkout: Workout;
  completedSessions: number;
  totalSessions: number;
}
