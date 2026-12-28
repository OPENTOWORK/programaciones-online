import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import {
    TrainerExerciseNoteModal,
    TrainerExerciseNoteTrigger,
} from '@/components/trainer/TrainerExerciseNotes';
import { ActionSheetModal } from '@/components/ui/ActionSheetModal';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { BlockCommentField } from '@/components/workout/BlockCommentField';
import { BlockLoadField } from '@/components/workout/BlockLoadField';
import { SessionResultsPanel } from '@/components/workout/SessionResultsPanel';
import { WorkoutPdfButton } from '@/components/workout/WorkoutPdfButton';
import { ExerciseRow } from '@/components/workout/ExerciseRow';
import { ExerciseVideoPanel } from '@/components/workout/ExerciseVideoPanel';
import { SessionLogVideos } from '@/components/workout/SessionLogVideos';
import { SessionVideoSendModal } from '@/components/workout/SessionVideoSendModal';
import { WorkoutSection } from '@/components/workout/WorkoutSection';
import { brandColor, colors, spacing, typography } from '@/constants/theme';
import { fontUiBold, fontUiRegular, fontUiSemibold } from '@/constants/fonts';
import { useSessionBlockComments } from '@/hooks/useSessionBlockComments';
import type { SessionWorkoutContent } from '@/hooks/useSessionRunner';
import { useSessionVideos } from '@/hooks/useSessionVideos';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useTrainerExerciseNotes } from '@/hooks/useTrainerExerciseNotes';
import { readCompletedBlockTimers, subscribeBlockTimerCompletion } from '@/lib/blockTimerCompletion';
import { formatSessionSectionTitle } from '@/lib/personalizedPlanContent';
import { buildWorkoutChecklist, type ChecklistItem } from '@/lib/sessionChecklist';
import type { SessionBlockComment } from '@/lib/sessionBlockCommentService';
import type { SessionVideoSource } from '@/lib/sessionVideoPicker';
import type { SessionLogVideo } from '@/lib/sessionVideoService';
import {
    formatTrainerExerciseNoteAge,
    resolveTrainerExerciseNoteTarget,
} from '@/lib/trainerExerciseNoteService';
import type { FeedbackAttachmentDraft } from '@/lib/trainerFeedbackMediaService';

type ActiveVideo = {
  key: string;
  name: string;
  videoId: string;
};

type SendTarget = {
  key: string;
  name: string;
};

interface SessionWorkoutViewProps {
  workout: SessionWorkoutContent;
  meta: string;
  scheduledDateLabel?: string;
  /** Nombre de la programación o del plan, para la cabecera del PDF. */
  programName?: string;
  checklist: ChecklistItem[];
  completed: Record<string, boolean>;
  feelings: string;
  onFeelingsChange: (value: string) => void;
  onToggleItem: (key: string) => void;
  onSetItems?: (keys: string[], checked: boolean) => void;
  onSave: () => void;
  saving: boolean;
  loadingLog?: boolean;
  error?: string | null;
  saved?: boolean;
  getVideoId: (name: string, aimharderEjerId?: number, youtubeVideoId?: string) => string | null;
  hasVideo: (name: string, aimharderEjerId?: number, youtubeVideoId?: string) => boolean;
  readOnly?: boolean;
  readOnlySubtitle?: string;
  logId?: string;
  userId?: string;
  ensureLog?: () => Promise<{ logId?: string; error?: string }>;
  onLogEnsured?: (logId: string) => void;
  /** Vídeos para el entrenador: solo Personal · Coaching. */
  allowFeedbackVideos?: boolean;
  /** Comentario del bloque: solo en planes personalizados. */
  allowBlockComments?: boolean;
  /** Contenido extra sobre los bloques, p. ej. el PDF adjunto a la sesión. */
  attachment?: ReactNode;
  /** Misma pantalla que el atleta, sin guardar marcas ni comentarios. */
  preview?: boolean;
  /** Corrección en vídeo del atleta (telestrator, solo web). */
  onAnnotatedVideo?: (draft: FeedbackAttachmentDraft, video: SessionLogVideo) => void;
  /**
   * Activa los apuntes privados del entrenador sobre cada ejercicio y cada vídeo.
   * Solo tiene efecto cuando quien mira el registro es entrenador o administrador.
   */
  trainerNotes?: { athleteId?: string; athletePlanId?: string; performedOn?: string };
}

export function SessionWorkoutView({
  workout,
  meta,
  scheduledDateLabel,
  programName,
  checklist,
  completed,
  feelings,
  onFeelingsChange,
  onToggleItem,
  onSetItems,
  onSave,
  saving,
  loadingLog = false,
  error,
  saved,
  getVideoId,
  hasVideo,
  readOnly = false,
  readOnlySubtitle,
  logId,
  userId,
  ensureLog,
  onLogEnsured,
  allowFeedbackVideos = false,
  allowBlockComments = false,
  attachment,
  preview = false,
  onAnnotatedVideo,
  trainerNotes,
}: SessionWorkoutViewProps) {
  const [activeVideo, setActiveVideo] = useState<ActiveVideo | null>(null);
  const timerSessionKey = [
    preview ? 'preview' : 'live',
    logId ?? '',
    workout.sessionNumber ?? '',
    workout.name,
    scheduledDateLabel ?? '',
  ].join('|');
  const [completedTimerBlocks, setCompletedTimerBlocks] = useState(() =>
    readCompletedBlockTimers(timerSessionKey),
  );
  const refreshCompletedTimerBlocks = useCallback(() => {
    setCompletedTimerBlocks(readCompletedBlockTimers(timerSessionKey));
  }, [timerSessionKey]);
  useFocusRefresh(refreshCompletedTimerBlocks);
  useEffect(() => subscribeBlockTimerCompletion(refreshCompletedTimerBlocks), [refreshCompletedTimerBlocks]);
  const [sendTarget, setSendTarget] = useState<SendTarget | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [previewCompleted, setPreviewCompleted] = useState<Record<string, boolean>>({});
  const [openResultBlocks, setOpenResultBlocks] = useState<Record<string, boolean>>({});
  const [previewResults, setPreviewResults] = useState<Record<string, string>>({});
  const liveSaveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const pendingLiveSaves = useRef<Record<string, string>>({});
  const locked = readOnly || preview;
  const sessionChecklist = checklist.length > 0 ? checklist : buildWorkoutChecklist(workout);
  const shownCompleted = preview ? previewCompleted : completed;
  const toggleShownItem = (key: string) => {
    if (readOnly) return;
    if (preview) {
      setPreviewCompleted((current) => ({ ...current, [key]: !current[key] }));
      return;
    }
    onToggleItem(key);
  };
  const setShownItems = (keys: string[], checked: boolean) => {
    if (readOnly || keys.length === 0) return;
    if (preview) {
      setPreviewCompleted((current) => {
        const next = { ...current };
        for (const key of keys) next[key] = checked;
        return next;
      });
      return;
    }
    onSetItems?.(keys, checked);
  };

  const {
    videos,
    isLoading: videosLoading,
    isUploading,
    uploadingExerciseKey,
    error: videosError,
    pendingUpload,
    uploadVideo,
    confirmPendingUpload,
    cancelPendingUpload,
    editPendingUpload,
    removeVideo,
  } = useSessionVideos(logId, userId);

  const {
    commentsByKey,
    savingBlockKey,
    error: blockCommentsError,
    saveText,
    saveResult,
    uploadAudio,
    removeAudio,
  } = useSessionBlockComments(logId, userId);
  const saveResultRef = useRef(saveResult);
  const ensureLogRef = useRef(ensureLog);
  saveResultRef.current = saveResult;
  ensureLogRef.current = ensureLog;
  useEffect(() => {
    const timers = liveSaveTimers.current;
    const pending = pendingLiveSaves.current;
    return () => {
      for (const timer of Object.values(timers)) clearTimeout(timer);
      for (const [itemKey, result] of Object.entries(pending)) {
        void saveResultRef.current(itemKey, result, ensureLogRef.current);
      }
    };
  }, []);

  const exerciseNotes = useTrainerExerciseNotes({
    athleteId: trainerNotes?.athleteId,
    sessionLogId: logId,
    athletePlanId: trainerNotes?.athletePlanId,
    performedOn: trainerNotes?.performedOn,
  });

  const [activeTrainerNote, setActiveTrainerNote] = useState<{
    exerciseKey: string;
    name: string;
    sessionVideoId?: string;
    contextLabel?: string;
  } | null>(null);

  const sentExerciseKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const video of videos) {
      if (video.exerciseKey) keys.add(video.exerciseKey);
    }
    return keys;
  }, [videos]);

  const completedTotal = sessionChecklist.filter((item) => shownCompleted[item.key]).length;
  const total = checklist.length;
  const metaParts = [scheduledDateLabel, meta]
    .filter(Boolean)
    .join(' · ')
    .split(' · ')
    .map((part) => part.trim())
    .filter((part, index, all) => {
      if (index === 0) return true;
      if (scheduledDateLabel && /^\d{4}-\d{2}-\d{2}$/.test(part)) return false;
      return all.indexOf(part) === index;
    });

  const openExerciseVideo = (
    key: string,
    name: string,
    aimharderEjerId?: number,
    youtubeVideoId?: string,
  ) => {
    const videoId = getVideoId(name, aimharderEjerId, youtubeVideoId);
    if (!videoId) return;
    setActiveVideo((current) => (current?.key === key ? null : { key, name, videoId }));
  };

  const handleUpload = async (source: SessionVideoSource, target?: SendTarget | null) => {
    setLocalError(null);
    const result = await uploadVideo({
      source,
      exerciseKey: target?.key,
      exerciseName: target?.name,
      ensureLogId: ensureLog,
    });

    if (result.logId && result.logId !== logId) {
      onLogEnsured?.(result.logId);
    }

    if (result.error) {
      setLocalError(result.error);
    }
  };

  const handleBlockCommentLog = (result: { logId?: string; error?: string }) => {
    if (result.logId && result.logId !== logId) {
      onLogEnsured?.(result.logId);
    }
    if (result.error) {
      setLocalError(result.error);
    }
  };

  const renderBlockComment = (blockKey: string) => (
    <BlockCommentField
      key={blockKey}
      blockKey={blockKey}
      comment={commentsByKey.get(blockKey)}
      readOnly={readOnly && !preview}
      disabled={locked}
      isSaving={savingBlockKey === blockKey}
      onSaveText={(text) => {
        if (locked) return;
        void saveText(blockKey, text, ensureLog).then(handleBlockCommentLog);
      }}
      onAudioReady={(draft) => {
        if (locked) return;
        void uploadAudio(blockKey, draft, ensureLog).then(handleBlockCommentLog);
      }}
      onRemoveAudio={() => {
        if (locked) return;
        void removeAudio(blockKey).then(handleBlockCommentLog);
      }}
    />
  );

  const shownComments = useMemo(() => {
    if (!preview) return commentsByKey;
    const next = new Map<string, SessionBlockComment>(commentsByKey);
    for (const [blockKey, result] of Object.entries(previewResults)) {
      const existing = next.get(blockKey);
      next.set(blockKey, {
        id: existing?.id ?? `preview-${blockKey}`,
        workoutLogId: existing?.workoutLogId ?? '',
        userId: existing?.userId ?? userId ?? '',
        blockKey,
        text: existing?.text,
        result: result || undefined,
        audioUrl: existing?.audioUrl,
        audioFileName: existing?.audioFileName,
        audioMimeType: existing?.audioMimeType,
        audioDurationSeconds: existing?.audioDurationSeconds,
        updatedAt: existing?.updatedAt,
      });
    }
    return next;
  }, [commentsByKey, preview, previewResults, userId]);

  const saveExerciseLoad = (itemKey: string, result: string) => {
    if (readOnly) return;
    if (preview) {
      setPreviewResults((current) => ({ ...current, [itemKey]: result }));
      return;
    }
    if (!userId) return;
    const timers = liveSaveTimers.current;
    pendingLiveSaves.current[itemKey] = result;
    if (timers[itemKey]) clearTimeout(timers[itemKey]);
    timers[itemKey] = setTimeout(() => {
      const next = pendingLiveSaves.current[itemKey];
      delete pendingLiveSaves.current[itemKey];
      delete timers[itemKey];
      if (next == null) return;
      void saveResult(itemKey, next, ensureLog).then(handleBlockCommentLog);
    }, 280);
  };

  const renderExerciseLoad = (itemKey: string, exerciseName: string) => (
    <BlockLoadField
      key={`load-${itemKey}`}
      blockKey={itemKey}
      blockLabel={exerciseName}
      comment={shownComments.get(itemKey)}
      variant="summary"
      onSaveLoad={() => undefined}
    />
  );

  const renderAfterBlock = (blockKey: string) =>
    allowBlockComments ? renderBlockComment(blockKey) : null;

  const renderTrainerExerciseNotes = (
    target: { name: string; exerciseKey: string },
    context?: { sessionVideoId?: string; contextLabel?: string },
  ) => {
    if (!exerciseNotes.enabled) return null;

    const { name, exerciseKey } = target;
    const notes = exerciseNotes.notesByExercise.get(exerciseKey) ?? [];
    const history = exerciseNotes.historyByKey[exerciseKey] ?? [];
    const summary = exerciseNotes.summaryByKey[exerciseKey];

    return (
      <TrainerExerciseNoteTrigger
        exerciseName={name}
        noteCount={notes.length}
        historyCount={summary?.historyCount ?? history.length}
        lastHistoryAge={
          summary ? formatTrainerExerciseNoteAge(summary.lastPerformedOn) : undefined
        }
        onPress={() =>
          setActiveTrainerNote({
            exerciseKey,
            name,
            sessionVideoId: context?.sessionVideoId,
            contextLabel: context?.contextLabel,
          })
        }
      />
    );
  };

  const renderExerciseNotes = (
    exerciseName: string,
    context?: { sessionVideoId?: string; contextLabel?: string },
  ) => {
    const target = resolveTrainerExerciseNoteTarget({ exerciseName });
    if (!target) return null;
    return renderTrainerExerciseNotes(target, context);
  };

  const renderVideoNotes = (video: SessionLogVideo) => {
    const target = resolveTrainerExerciseNoteTarget({
      exerciseName: video.exerciseName,
      sessionVideoId: video.id,
    });
    if (!target) return null;

    const displayName =
      video.exerciseName?.trim() || video.fileName?.trim() || target.name;

    return renderTrainerExerciseNotes(
      { exerciseKey: target.exerciseKey, name: displayName },
      { sessionVideoId: video.id },
    );
  };

  const sectionProps = (sectionKey: string) => ({
    sectionKey,
    completedItems: shownCompleted,
    showChecklist: false,
    sectionItemKeys: sessionChecklist.filter((item) => item.section === sectionKey).map((item) => item.key),
    onExercisePress: (
      name: string,
      aimharderEjerId?: number,
      youtubeVideoId?: string,
      itemKey?: string,
    ) => openExerciseVideo(itemKey || name, name, aimharderEjerId, youtubeVideoId),
    hasExerciseVideo: (name: string, aimharderEjerId?: number, youtubeVideoId?: string) =>
      hasVideo(name, aimharderEjerId, youtubeVideoId),
    activeExerciseName: activeVideo?.name,
    activeVideoKey: activeVideo?.key,
    renderExerciseVideo: (itemKey: string) =>
      activeVideo?.key === itemKey ? (
        <ExerciseVideoPanel
          exerciseName={activeVideo.name}
          youtubeVideoId={activeVideo.videoId}
          onClose={() => setActiveVideo(null)}
        />
      ) : null,
    onSendExerciseVideo:
      locked || !allowFeedbackVideos
        ? undefined
        : (exerciseKey: string, exerciseName: string) => {
            setSendTarget({ key: exerciseKey, name: exerciseName });
          },
    uploadingExerciseKey: locked ? null : uploadingExerciseKey,
    sentExerciseKeys: locked ? undefined : sentExerciseKeys,
    renderAfterBlock,
    renderBlockResults: (blockKey: string) => (
      <SessionResultsPanel
        items={sessionChecklist.filter(
          (item) =>
            (item.key === blockKey || item.key.startsWith(`${blockKey}:`)) &&
            !/^(descanso|rest)\b/i.test(item.label.trim()),
        )}
        commentsByKey={shownComments}
        completedItems={shownCompleted}
        open={Boolean(openResultBlocks[blockKey])}
        readOnly={readOnly && !preview}
        disabled={readOnly || (!preview && !userId)}
        savingBlockKey={savingBlockKey}
        onToggle={() =>
          setOpenResultBlocks((current) => ({ ...current, [blockKey]: !current[blockKey] }))
        }
        onToggleItem={readOnly ? undefined : toggleShownItem}
        onToggleItems={readOnly ? undefined : setShownItems}
        onSaveLoad={saveExerciseLoad}
      />
    ),
    renderExerciseLoad,
    // El crono acompaña al entreno en marcha, no al registro que ya cerró el atleta.
    showBlockTimers: !readOnly || preview,
    timerSessionKey,
    completedTimerBlocks,
    renderExerciseExtra: exerciseNotes.enabled
      ? (exerciseName: string) => renderExerciseNotes(exerciseName)
      : undefined,
  });

  if (loadingLog) {
    return <ActivityIndicator color={colors.accent} style={styles.loader} />;
  }

  const displayError = localError || videosError || blockCommentsError || error;

  return (
    <View style={styles.screen}>
      <View style={styles.hero}>
        <Text style={styles.title}>{workout.name}</Text>
        {metaParts.length > 0 ? (
          <Text style={styles.meta}>{metaParts.join('  ·  ')}</Text>
        ) : null}
        <WorkoutPdfButton
          source={{
            programName,
            title: workout.name,
            dateLabel: scheduledDateLabel,
            duration: workout.estimatedDuration,
            warmup: workout.warmup,
            main: workout.main,
            core: workout.core,
            cooldown: workout.cooldown,
            sessionNumber: workout.sessionNumber,
            kind: workout.kind,
            exercises: workout.exercises,
          }}
        />
      </View>

      {total > 0 && !preview ? (
        <View style={styles.progressBlock}>
          <View style={styles.progressHead}>
            <Text style={styles.progressCount}>
              {completedTotal} de {total}
            </Text>
            <Text style={styles.progressLabel}>
              {readOnly ? 'Partes completadas por el atleta' : 'Partes completadas'}
            </Text>
          </View>
          <ProgressBar
            value={completedTotal}
            max={total}
            showPercent={false}
            color={colors.accent}
          />
        </View>
      ) : null}

      {readOnly && !preview && total === 0 ? (
        <Text style={styles.textOnlyHint}>{readOnlySubtitle ?? 'Registro del atleta'}</Text>
      ) : null}

      {attachment}

      <WorkoutSection title="Calentamiento" content={workout.warmup} icon="warmup" {...sectionProps('warmup')} />
      <WorkoutSection
        title={formatSessionSectionTitle(workout.sessionNumber, workout.name, workout.kind)}
        content={workout.main}
        icon="main"
        variant="featured"
        {...sectionProps('main')}
      />
      {workout.core?.trim() ? (
        <WorkoutSection title="Core / Accesorio" content={workout.core} icon="core" {...sectionProps('core')} />
      ) : null}

      {workout.exercises.length > 0 &&
      !workout.warmup?.trim() &&
      !workout.main?.trim() &&
      !workout.core?.trim() ? (
        <View>
          <View style={styles.exerciseHeader}>
            <SectionHeader title="Ejercicios" subtitle={`${workout.exercises.length} ejercicios`} />
          </View>
          <SessionResultsPanel
            items={sessionChecklist.filter((item) => item.section === 'exercises')}
            commentsByKey={shownComments}
            completedItems={shownCompleted}
            open={Boolean(openResultBlocks.exercises)}
            readOnly={readOnly && !preview}
            disabled={readOnly || (!preview && !userId)}
            savingBlockKey={savingBlockKey}
            onToggle={() =>
              setOpenResultBlocks((current) => ({ ...current, exercises: !current.exercises }))
            }
            onToggleItem={readOnly ? undefined : toggleShownItem}
            onToggleItems={readOnly ? undefined : setShownItems}
            onSaveLoad={saveExerciseLoad}
          />
          {workout.exercises.map((exercise) => {
            const key = `ex:${exercise.id}`;
            const isVideoActive = activeVideo?.key === exercise.id;
            return (
              <View key={exercise.id} style={styles.exerciseBlock}>
                <ExerciseRow
                  exercise={exercise}
                  completed={!!shownCompleted[key]}
                  showCheckbox={false}
                  hasVideo={hasVideo(exercise.name, exercise.aimharderEjerId, exercise.youtubeVideoId)}
                  isVideoActive={isVideoActive}
                  onOpenVideo={() =>
                    openExerciseVideo(
                      exercise.id,
                      exercise.name,
                      exercise.aimharderEjerId,
                      exercise.youtubeVideoId,
                    )
                  }
                  onSendVideo={
                    locked || !allowFeedbackVideos
                      ? undefined
                      : () => setSendTarget({ key, name: exercise.name })
                  }
                  isSendingVideo={!locked && uploadingExerciseKey === key}
                  hasSentVideo={!locked && sentExerciseKeys.has(key)}
                  renderExtra={renderExerciseNotes(exercise.name)}
                />
                {renderExerciseLoad(key, exercise.name)}
                {activeVideo?.key === exercise.id ? (
                  <ExerciseVideoPanel
                    exerciseName={activeVideo.name}
                    youtubeVideoId={activeVideo.videoId}
                    onClose={() => setActiveVideo(null)}
                  />
                ) : null}
                {renderAfterBlock(key)}
              </View>
            );
          })}
        </View>
      ) : null}

      <WorkoutSection title="Vuelta a la calma" content={workout.cooldown} icon="cooldown" {...sectionProps('cooldown')} />

      {allowBlockComments && readOnly && !preview && feelings.trim() ? (
        <Card style={styles.feelingsCard}>
          <Text style={styles.feelingsLabel}>Sensaciones del atleta</Text>
          <Text style={styles.feelingsReadOnly}>{feelings}</Text>
        </Card>
      ) : null}

      {!locked || preview ? (
        <>
          {allowBlockComments && !preview ? (
            <Input
              label="¿Cómo te has sentido?"
              value={feelings}
              onChangeText={onFeelingsChange}
              placeholder="Energía, fatiga, dolor, sensaciones…"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              style={styles.feelingsInput}
            />
          ) : null}

          {allowFeedbackVideos && !preview ? (
            <SessionLogVideos
              videos={videos}
              isLoading={videosLoading}
              isUploading={isUploading && !uploadingExerciseKey}
              error={videosError}
              onUpload={(source) => void handleUpload(source)}
              onRemove={(videoId) => void removeVideo(videoId)}
              readOnly={false}
              canUpload
            />
          ) : null}

          {preview ? null : saved ? (
            <Card style={styles.successCard}>
              <Text style={styles.successTitle}>Sesión guardada</Text>
              <Text style={styles.successText}>
                {allowFeedbackVideos
                  ? 'Tu entrenador podrá ver tu progreso, sensaciones y videos del entreno.'
                  : allowBlockComments
                    ? 'Tu entrenador podrá ver tu progreso y sensaciones del entreno.'
                    : 'Tu entrenador podrá ver tu progreso del entreno.'}
              </Text>
            </Card>
          ) : (
            <Button title="Guardar sesión" onPress={onSave} loading={saving} style={styles.saveBtn} />
          )}
        </>
      ) : (
        <SessionLogVideos
          videos={videos}
          isLoading={videosLoading}
          readOnly
          compact={false}
          onAnnotatedVideo={onAnnotatedVideo}
          renderVideoExtra={exerciseNotes.enabled ? renderVideoNotes : undefined}
        />
      )}

      {displayError ? <Text style={styles.error}>{displayError}</Text> : null}

      <ActionSheetModal
        visible={allowFeedbackVideos && Boolean(sendTarget)}
        title={sendTarget ? `Vídeo · ${sendTarget.name}` : 'Enviar vídeo'}
        subtitle="Graba cómo haces el ejercicio o elige un vídeo de la galería."
        onClose={() => setSendTarget(null)}
        actions={[
          {
            key: 'camera',
            label: isUploading ? 'Abriendo cámara…' : 'Grabar con la cámara',
            disabled: isUploading,
            onPress: () => {
              const target = sendTarget;
              setSendTarget(null);
              void handleUpload('camera', target);
            },
          },
          {
            key: 'library',
            label: isUploading ? 'Subiendo…' : Platform.OS === 'web' ? 'Elegir vídeo' : 'Elegir de la galería',
            disabled: isUploading,
            onPress: () => {
              const target = sendTarget;
              setSendTarget(null);
              void handleUpload('library', target);
            },
          },
        ]}
      />

      <SessionVideoSendModal
        visible={Boolean(pendingUpload)}
        exerciseName={pendingUpload?.exerciseName}
        sending={isUploading}
        onSend={() => {
          void confirmPendingUpload().then((result) => {
            if (result.logId && result.logId !== logId) {
              onLogEnsured?.(result.logId);
            }
            if (result.error) {
              setLocalError(result.error);
            }
          });
        }}
        onEdit={() => {
          void editPendingUpload().then((result) => {
            if (result?.error) {
              setLocalError(result.error);
            }
          });
        }}
        onCancel={cancelPendingUpload}
      />

      {activeTrainerNote && exerciseNotes.enabled ? (
        <TrainerExerciseNoteModal
          visible
          onClose={() => setActiveTrainerNote(null)}
          exerciseName={activeTrainerNote.name}
          notes={exerciseNotes.notesByExercise.get(activeTrainerNote.exerciseKey) ?? []}
          history={exerciseNotes.historyByKey[activeTrainerNote.exerciseKey] ?? []}
          historyLoading={exerciseNotes.loadingHistoryKey === activeTrainerNote.exerciseKey}
          isSaving={exerciseNotes.savingKey === activeTrainerNote.exerciseKey}
          nextSetNumber={exerciseNotes.nextSetNumber(activeTrainerNote.exerciseKey)}
          contextLabel={activeTrainerNote.contextLabel}
          error={exerciseNotes.error}
          onSave={(draft, noteId) => {
            void exerciseNotes.saveNote({
              exerciseKey: activeTrainerNote.exerciseKey,
              exerciseName: activeTrainerNote.name,
              draft,
              noteId,
              sessionVideoId: activeTrainerNote.sessionVideoId,
            });
          }}
          onRemove={(note) => {
            void exerciseNotes.removeNote(note);
          }}
          onRequestHistory={() => {
            void exerciseNotes.loadHistory(activeTrainerNote.exerciseKey);
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    gap: spacing.md,
  },
  loader: { marginTop: spacing.xl },
  hero: {
    gap: 4,
  },
  title: {
    fontFamily: fontUiBold,
    fontWeight: 'normal',
    color: colors.text,
    fontSize: 24,
    lineHeight: 30,
  },
  meta: {
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: brandColor('body', '#C5CAD3'),
    fontSize: 14,
    lineHeight: 20,
  },
  progressBlock: {
    gap: 8,
    padding: 14,
    borderRadius: 14,
    backgroundColor: brandColor('card', '#12161C'),
    borderWidth: 1,
    borderColor: brandColor('cardBorder', '#2C313A'),
  },
  progressHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  progressCount: {
    fontFamily: fontUiSemibold,
    fontWeight: 'normal',
    color: colors.text,
    fontSize: 16,
    lineHeight: 22,
  },
  progressLabel: {
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    flexShrink: 1,
    textAlign: 'right',
  },
  textOnlyHint: {
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: brandColor('body', '#C5CAD3'),
    fontSize: 13,
    lineHeight: 18,
  },
  exerciseBlock: { marginBottom: spacing.xs },
  exerciseHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  markAllText: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: '600',
  },
  feelingsCard: { marginTop: spacing.md },
  feelingsLabel: {
    ...typography.caption,
    color: colors.accent,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: spacing.xs,
  },
  feelingsReadOnly: { ...typography.body, color: colors.text, lineHeight: 22 },
  feelingsInput: { minHeight: 110, paddingTop: 14, marginTop: spacing.md },
  saveBtn: { marginTop: spacing.lg },
  successCard: {
    marginTop: spacing.lg,
    borderColor: `${colors.success}55`,
    backgroundColor: `${colors.success}12`,
  },
  successTitle: { ...typography.body, color: colors.success, fontWeight: '700', marginBottom: spacing.xs },
  successText: { ...typography.bodySmall, color: colors.textSecondary, lineHeight: 20 },
  error: { ...typography.bodySmall, color: colors.danger, textAlign: 'center', marginTop: spacing.sm },
});
