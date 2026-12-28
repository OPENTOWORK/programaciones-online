import { Fragment, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { AppIcon } from '@/components/ui/AppIcon';
import { BlockTimerButton } from '@/components/workout/BlockTimerButton';
import { Card } from '@/components/ui/Card';
import { borderRadius, brandColor, colors, spacing, typography, withAlpha } from '@/constants/theme';
import { fontUiRegular, fontUiSemibold } from '@/constants/fonts';
import type { AppIconName } from '@/constants/icons';
import {
  parseFreeTextBlockContent,
  type FreeTextBlockVideo,
} from '@/lib/freeTextBlockVideos';
import {
  isFreeTextBlockLabel,
  isKnownBlockLabel,
  isStructuredWorkoutContent,
  parseWorkoutContent,
  type WorkoutContentBlock,
} from '@/lib/workoutContentParser';
import { resolveWorkoutBlockTimer } from '@/lib/workoutBlockTimer';
import {
  formatWorkoutNoteText,
  parseBlockItemForDisplay,
  parseTimingForDisplay,
  splitBlockTimingMetadata,
  type TimingDisplayPart,
} from '@/lib/workoutDisplayFormat';

import { parseExerciseLabelFromBlockItem } from '@/lib/exerciseName';

interface WorkoutSectionProps {
  title: string;
  content: string;
  icon?: AppIconName;
  variant?: 'default' | 'featured';
  sectionKey?: string;
  completedItems?: Record<string, boolean>;
  onToggleItem?: (key: string) => void;
  onToggleSection?: (keys: string[], checked: boolean) => void;
  sectionItemKeys?: string[];
  onExercisePress?: (
    exerciseName: string,
    aimharderEjerId?: number,
    youtubeVideoId?: string,
    itemKey?: string,
  ) => void;
  hasExerciseVideo?: (
    exerciseName: string,
    aimharderEjerId?: number,
    youtubeVideoId?: string,
  ) => boolean;
  activeExerciseName?: string;
  activeVideoKey?: string;
  onSendExerciseVideo?: (exerciseKey: string, exerciseName: string) => void;
  uploadingExerciseKey?: string | null;
  sentExerciseKeys?: Set<string> | string[];
  renderAfterBlock?: (blockKey: string, blockIndex: number, blockLabel?: string) => ReactNode;
  renderBlockResults?: (blockKey: string) => ReactNode;
  renderExerciseVideo?: (itemKey: string, exerciseName: string) => ReactNode;
  /** Cronos dentro de cada bloque: solo en la sesión que el atleta está haciendo. */
  showBlockTimers?: boolean;
  /** Identifica la sesión para recordar qué bloques ya cerró el crono. */
  timerSessionKey?: string;
  completedTimerBlocks?: ReadonlySet<string>;
  /** Contenido propio bajo cada ejercicio, p. ej. los apuntes privados del entrenador. */
  renderExerciseExtra?: (exerciseName: string) => ReactNode;
  renderExerciseLoad?: (itemKey: string, exerciseName: string) => ReactNode;
  showChecklist?: boolean;
}

function TimingPartPill({ part }: { part: TimingDisplayPart }) {
  const iconName = part.icon === 'time' ? 'time' : part.icon === 'rounds' ? 'frequency' : 'info';

  return (
    <View style={styles.timingPill}>
      <AppIcon name={iconName} size={13} color={colors.textMuted} outlined />
      <Text style={styles.timingValue}>{part.value}</Text>
      {part.unit ? <Text style={styles.timingUnit}>{part.unit}</Text> : null}
    </View>
  );
}

function RoundsBadge({ part }: { part: TimingDisplayPart }) {
  const label = part.unit ? `${part.value} ${part.unit}` : part.value;

  return (
    <View style={styles.roundsBadge} accessibilityRole="text" accessibilityLabel={label}>
      <Text style={styles.roundsValue}>{part.value}</Text>
      {part.unit ? <Text style={styles.roundsUnit}>{part.unit}</Text> : null}
    </View>
  );
}

interface BlockItemsProps {
  items: string[];
  blockIndex: number;
  sectionKey?: string;
  completedItems?: Record<string, boolean>;
  onToggleItem?: (key: string) => void;
  onExercisePress?: (
    exerciseName: string,
    aimharderEjerId?: number,
    youtubeVideoId?: string,
    itemKey?: string,
  ) => void;
  hasExerciseVideo?: (
    exerciseName: string,
    aimharderEjerId?: number,
    youtubeVideoId?: string,
  ) => boolean;
  activeExerciseName?: string;
  activeVideoKey?: string;
  onSendExerciseVideo?: (exerciseKey: string, exerciseName: string) => void;
  uploadingExerciseKey?: string | null;
  sentExerciseKeys?: Set<string> | string[];
  renderExerciseExtra?: (exerciseName: string) => ReactNode;
  renderExerciseLoad?: (itemKey: string, exerciseName: string) => ReactNode;
  renderExerciseVideo?: (itemKey: string, exerciseName: string) => ReactNode;
  showChecklist?: boolean;
}

function hasSentVideo(sentExerciseKeys: Set<string> | string[] | undefined, key: string) {
  if (!sentExerciseKeys) return false;
  if (sentExerciseKeys instanceof Set) return sentExerciseKeys.has(key);
  return sentExerciseKeys.includes(key);
}

function BlockItems({
  items,
  blockIndex,
  sectionKey,
  completedItems,
  onToggleItem,
  onExercisePress,
  hasExerciseVideo,
  activeExerciseName,
  activeVideoKey,
  onSendExerciseVideo,
  uploadingExerciseKey,
  sentExerciseKeys,
  renderExerciseExtra,
  renderExerciseLoad,
  renderExerciseVideo,
  showChecklist = true,
}: BlockItemsProps) {
  if (items.length === 0) return null;

  return (
    <View style={styles.itemsList}>
      {items.map((item, index) => {
        const display = parseBlockItemForDisplay(item);
        const exerciseName = display.name || parseExerciseLabelFromBlockItem(item);
        const showVideo =
          hasExerciseVideo?.(exerciseName, undefined, display.youtubeVideoId) ?? false;
        const itemKey = sectionKey ? `${sectionKey}:b${blockIndex}:i${index}` : '';
        const isChecked = itemKey ? !!completedItems?.[itemKey] : false;
        const showCheckbox = showChecklist && Boolean(itemKey && (onToggleItem || completedItems));
        const isActive = activeVideoKey
          ? activeVideoKey === itemKey
          : Boolean(activeExerciseName) &&
            activeExerciseName?.toLowerCase() === exerciseName.toLowerCase();
        const canSendVideo = Boolean(onSendExerciseVideo && itemKey && exerciseName.trim());
        const isUploadingThis = Boolean(uploadingExerciseKey && uploadingExerciseKey === itemKey);
        const alreadySent = hasSentVideo(sentExerciseKeys, itemKey);

        const openVideo = () => {
          if (showVideo) onExercisePress?.(exerciseName, undefined, display.youtubeVideoId, itemKey);
        };

        const sendLabel = isUploadingThis
          ? 'Subiendo vídeo…'
          : alreadySent
            ? 'Enviar otro vídeo'
            : 'Enviar vídeo';

        const metricParts = [
          display.quantity?.trim(),
          display.load
            ? `${display.loadLabel ? `${display.loadLabel}: ` : ''}${display.load}`.trim()
            : '',
        ].filter(Boolean);
        const metricLine = metricParts.join(' · ');

        return (
          <View key={`${item}-${index}`}>
            <View
              style={[
                styles.itemRow,
                isActive && styles.itemRowActive,
                isChecked && styles.itemRowChecked,
              ]}
            >
              {showCheckbox ? (
                onToggleItem ? (
                  <Pressable
                    onPress={() => onToggleItem(itemKey)}
                    style={styles.itemCheckbox}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isChecked }}
                  >
                    <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
                      {isChecked ? <Text style={styles.checkmark}>✓</Text> : null}
                    </View>
                  </Pressable>
                ) : (
                  <View style={styles.itemCheckbox}>
                    <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
                      {isChecked ? <Text style={styles.checkmark}>✓</Text> : null}
                    </View>
                  </View>
                )
              ) : showChecklist ? (
                <View style={styles.itemBullet} />
              ) : null}

              <View style={styles.itemMainLine}>
                <Pressable
                  onPress={() => {
                    if (showChecklist && onToggleItem && itemKey) onToggleItem(itemKey);
                  }}
                  disabled={!showChecklist || !onToggleItem || !itemKey}
                  style={styles.itemNamePressable}
                >
                  <Text style={[styles.itemName, isChecked && styles.itemNameChecked]} numberOfLines={2}>
                    {display.name}
                  </Text>
                </Pressable>

                {metricLine ? (
                  <Text style={styles.itemMetricInline} numberOfLines={2}>
                    {metricLine}
                  </Text>
                ) : null}

                {renderExerciseExtra?.(exerciseName)}

                {showVideo || canSendVideo ? (
                  <View style={styles.itemIconRow}>
                    {showVideo ? (
                      <Pressable
                        onPress={openVideo}
                        style={[styles.itemIconBtn, isActive && styles.itemIconBtnActive]}
                        accessibilityRole="button"
                        accessibilityLabel={isActive ? 'Ocultar vídeo' : 'Ver vídeo'}
                      >
                        <AppIcon name="play" size={16} color={colors.textSecondary} outlined />
                      </Pressable>
                    ) : null}
                    {canSendVideo ? (
                      <Pressable
                        onPress={() => onSendExerciseVideo?.(itemKey, exerciseName)}
                        disabled={isUploadingThis}
                        style={[styles.itemIconBtn, isUploadingThis && styles.itemIconBtnMuted]}
                        accessibilityRole="button"
                        accessibilityLabel={sendLabel}
                      >
                        <AppIcon name="camera" size={16} color={colors.textSecondary} outlined />
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>
            </View>
            {itemKey && renderExerciseLoad ? renderExerciseLoad(itemKey, exerciseName) : null}
            {renderExerciseVideo?.(itemKey || exerciseName, exerciseName)}
          </View>
        );
      })}
    </View>
  );
}

interface BlockCardProps extends Omit<BlockItemsProps, 'items'> {
  block: WorkoutContentBlock;
  /** Añade el crono del formato del bloque (AMRAP, For time, EMOM, Tabata o crono). */
  showTimer?: boolean;
  blockKey?: string;
  timerSessionKey?: string;
  timerCompleted?: boolean;
  renderBlockResults?: (blockKey: string) => ReactNode;
}

/** Vídeos que el entrenador ha colgado de un bloque de texto, que no tiene lista de ejercicios. */
function FreeTextVideoChips({
  videos,
  videoKeyPrefix,
  activeExerciseName,
  activeVideoKey,
  onExercisePress,
  renderExerciseVideo,
}: {
  videos: FreeTextBlockVideo[];
  videoKeyPrefix?: string;
  activeExerciseName?: string;
  activeVideoKey?: string;
  onExercisePress?: (
    exerciseName: string,
    aimharderEjerId?: number,
    youtubeVideoId?: string,
    itemKey?: string,
  ) => void;
  renderExerciseVideo?: (itemKey: string, exerciseName: string) => ReactNode;
}) {
  if (videos.length === 0) return null;

  const activeVideo = videos
    .map((video, index) => {
      const label = video.label.trim() || 'Ver vídeo';
      const videoKey = videoKeyPrefix ? `${videoKeyPrefix}:v${index}` : `${video.youtubeVideoId}-${index}`;
      const isActive = activeVideoKey
        ? activeVideoKey === videoKey
        : Boolean(activeExerciseName) && activeExerciseName?.toLowerCase() === label.toLowerCase();
      return isActive ? { videoKey, label } : null;
    })
    .find(Boolean);

  return (
    <View>
      <View style={styles.textVideos}>
        {videos.map((video, index) => {
          const label = video.label.trim() || 'Ver vídeo';
          const videoKey = videoKeyPrefix ? `${videoKeyPrefix}:v${index}` : `${video.youtubeVideoId}-${index}`;
          const isActive = activeVideoKey
            ? activeVideoKey === videoKey
            : Boolean(activeExerciseName) && activeExerciseName?.toLowerCase() === label.toLowerCase();

          return (
            <Pressable
              key={`${video.youtubeVideoId}-${index}`}
              onPress={() => onExercisePress?.(label, undefined, video.youtubeVideoId, videoKey)}
              disabled={!onExercisePress}
              style={({ pressed }) => [
                styles.textVideoChip,
                isActive && styles.textVideoChipActive,
                pressed && styles.itemRowPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Ver vídeo de ${label}`}
            >
              <AppIcon name="play" size={14} color={colors.textSecondary} outlined />
              <Text style={styles.textVideoChipText} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {activeVideo ? renderExerciseVideo?.(activeVideo.videoKey, activeVideo.label) : null}
    </View>
  );
}

/** Texto libre: se muestra exactamente como lo escribió el entrenador. */
function WorkoutTextCard({
  block,
  blockIndex,
  sectionKey,
  completedItems,
  onToggleItem,
  onExercisePress,
  activeExerciseName,
  activeVideoKey,
  renderExerciseLoad,
  renderExerciseVideo,
  showChecklist = true,
  blockKey,
  renderBlockResults,
}: BlockCardProps) {
  const { body: text, videos } = parseFreeTextBlockContent(block.text ?? '');
  const title = block.label.trim();
  const itemKey = sectionKey ? `${sectionKey}:b${blockIndex}:text` : '';
  const isChecked = itemKey ? !!completedItems?.[itemKey] : false;
  const showCheckbox = showChecklist && Boolean(itemKey && (onToggleItem || completedItems));

  const body = text ? <Text style={styles.noteText}>{formatWorkoutNoteText(text)}</Text> : null;

  return (
    <View style={styles.noteCard}>
      {title ? (
        <Text style={[styles.noteTitle, text ? styles.noteTitleWithBody : undefined]}>{title}</Text>
      ) : null}
      {showCheckbox ? (
        <Pressable
          onPress={() => onToggleItem?.(itemKey)}
          disabled={!onToggleItem}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: isChecked }}
          style={[styles.plainCheckRow, isChecked && styles.itemRowChecked]}
        >
          <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
            {isChecked ? <Text style={styles.checkmark}>✓</Text> : null}
          </View>
          <View style={styles.itemCopy}>{body}</View>
        </Pressable>
      ) : (
        body
      )}
      <FreeTextVideoChips
        videos={videos}
        videoKeyPrefix={itemKey || undefined}
        activeExerciseName={activeExerciseName}
        activeVideoKey={activeVideoKey}
        onExercisePress={onExercisePress}
        renderExerciseVideo={renderExerciseVideo}
      />
      {itemKey && renderExerciseLoad ? renderExerciseLoad(itemKey, title || 'Ejercicio') : null}
      {blockKey && renderBlockResults ? renderBlockResults(blockKey) : null}
    </View>
  );
}

/**
 * Bloque escrito a mano por el entrenador: su primera línea es un título, no un
 * tipo de entrenamiento, así que se lee como una nota y no como una etiqueta.
 */
function WorkoutNoteCard({ block, ...itemProps }: BlockCardProps) {
  const timingParts = (block.timing ?? '')
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean);

  // En texto libre el nombre del bloque viaja en la cabecera, delante del cuerpo.
  const isFreeText = isFreeTextBlockLabel(block.label);
  const title = isFreeText ? timingParts[0] ?? '' : block.label.trim();
  const details = isFreeText ? timingParts.slice(1) : timingParts;
  const roundDetails = details
    .map((detail) => parseTimingForDisplay(detail, block.label).find((part) => part.icon === 'rounds'))
    .filter((part): part is TimingDisplayPart => Boolean(part));
  const otherDetails = details.filter(
    (detail) => !parseTimingForDisplay(detail, block.label).some((part) => part.icon === 'rounds'),
  );
  const hasBody = otherDetails.length > 0 || block.items.length > 0;

  return (
    <View style={styles.noteCard}>
      {title || roundDetails.length > 0 ? (
        <View style={styles.blockTitleRow}>
          {title ? (
            <Text style={[styles.noteTitle, hasBody ? styles.noteTitleWithBody : undefined]}>{title}</Text>
          ) : null}
          {roundDetails.map((part, index) => (
            <RoundsBadge key={`rounds-${part.value}-${index}`} part={part} />
          ))}
        </View>
      ) : null}
      {otherDetails.map((detail, index) => (
        <Text key={`${detail}-${index}`} style={styles.noteDetail}>
          {formatWorkoutNoteText(detail)}
        </Text>
      ))}
      <BlockItems items={block.items} {...itemProps} />
      {itemProps.blockKey && itemProps.renderBlockResults
        ? itemProps.renderBlockResults(itemProps.blockKey)
        : null}
    </View>
  );
}

function SectionMarkAll({
  keys,
  completedItems,
  onToggleSection,
}: {
  keys: string[];
  completedItems?: Record<string, boolean>;
  onToggleSection?: (keys: string[], checked: boolean) => void;
}) {
  const allChecked = keys.length > 0 && keys.every((key) => completedItems?.[key]);

  return (
    <Pressable
      onPress={() => onToggleSection?.(keys, !allChecked)}
      disabled={!onToggleSection}
      style={styles.sectionMark}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: allChecked }}
      accessibilityLabel={allChecked ? 'Desmarcar todos los ejercicios' : 'Marcar todos los ejercicios'}
    >
      <View style={[styles.checkbox, allChecked && styles.checkboxChecked]}>
        {allChecked ? <Text style={styles.checkmark}>✓</Text> : null}
      </View>
    </Pressable>
  );
}

function normalizeBlockText(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function titleRepeatsLabel(label: string, title: string) {
  const normalizedLabel = normalizeBlockText(label);
  const normalizedTitle = normalizeBlockText(title);
  if (!normalizedLabel || !normalizedTitle) return false;
  if (normalizedTitle === normalizedLabel || normalizedTitle.startsWith(`${normalizedLabel} `)) {
    return true;
  }
  const escaped = normalizedLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(normalizedTitle);
}

function WorkoutBlockCard({ block, showTimer, timerSessionKey, timerCompleted = false, ...itemProps }: BlockCardProps) {
  if (block.text !== undefined) {
    return <WorkoutTextCard block={block} {...itemProps} />;
  }

  if (!isKnownBlockLabel(block.label) || isFreeTextBlockLabel(block.label)) {
    return <WorkoutNoteCard block={block} {...itemProps} />;
  }

  const { blockTitle, pillTiming } = splitBlockTimingMetadata(block.timing);
  const timingParts = parseTimingForDisplay(pillTiming, block.label);
  const roundParts = timingParts.filter((part) => part.icon === 'rounds');
  const pillParts = timingParts.filter((part) => part.icon !== 'time' && part.icon !== 'info' && part.icon !== 'rounds');
  const timerPlan = showTimer ? resolveWorkoutBlockTimer(block) : null;
  const hideLabel = Boolean(blockTitle && titleRepeatsLabel(block.label, blockTitle));

  return (
    <View style={[styles.blockCard, timerCompleted && styles.blockCardDone]}>
      <View style={styles.blockHeader}>
        <View style={styles.blockHeaderTop}>
          {hideLabel ? null : <Text style={styles.blockLabel}>{block.label}</Text>}
          {blockTitle || roundParts.length > 0 ? (
            <View style={styles.blockTitleRow}>
              {blockTitle ? <Text style={styles.blockTitleText}>{blockTitle}</Text> : null}
              {roundParts.map((part, index) => (
                <RoundsBadge key={`rounds-${part.value}-${index}`} part={part} />
              ))}
            </View>
          ) : null}
        </View>
        {pillParts.length > 0 ? (
          <View style={styles.timingRow}>
            {pillParts.map((part, index) => (
              <TimingPartPill key={`${part.icon}-${part.value}-${index}`} part={part} />
            ))}
          </View>
        ) : null}
      </View>

      {timerPlan ? (
        <BlockTimerButton
          plan={timerPlan}
          block={block}
          sessionKey={timerSessionKey}
          blockKey={itemProps.blockKey}
          completed={timerCompleted}
        />
      ) : null}

      <BlockItems items={block.items} {...itemProps} />
      {itemProps.blockKey && itemProps.renderBlockResults
        ? itemProps.renderBlockResults(itemProps.blockKey)
        : null}
    </View>
  );
}

export function WorkoutSection({
  title,
  content,
  icon = 'main',
  variant = 'default',
  sectionKey,
  completedItems,
  onToggleItem,
  onToggleSection,
  sectionItemKeys,
  onExercisePress,
  hasExerciseVideo,
  activeExerciseName,
  activeVideoKey,
  onSendExerciseVideo,
  uploadingExerciseKey,
  sentExerciseKeys,
  renderAfterBlock,
  renderBlockResults,
  showBlockTimers = false,
  timerSessionKey,
  completedTimerBlocks,
  renderExerciseExtra,
  renderExerciseLoad,
  renderExerciseVideo,
  showChecklist = true,
}: WorkoutSectionProps) {
  if (!content?.trim()) return null;

  const structured = isStructuredWorkoutContent(content);
  const blocks = structured ? parseWorkoutContent(content) : [];
  const plain = structured ? null : parseFreeTextBlockContent(content);
  const itemProps = {
    sectionKey,
    completedItems,
    onToggleItem,
    onExercisePress,
    hasExerciseVideo,
    activeExerciseName,
    activeVideoKey,
    onSendExerciseVideo,
    uploadingExerciseKey,
    sentExerciseKeys,
    renderExerciseExtra,
    renderExerciseLoad,
    renderExerciseVideo,
    showChecklist,
  };

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <AppIcon name={icon} size={16} color={colors.textMuted} outlined />
        <Text style={styles.headerTitle}>{title}</Text>
        {showChecklist && sectionItemKeys?.length && (onToggleSection || completedItems) ? (
          <SectionMarkAll
            keys={sectionItemKeys}
            completedItems={completedItems}
            onToggleSection={onToggleSection}
          />
        ) : null}
      </View>

      {structured ? (
        <View style={styles.blocks}>
          {blocks.map((block, index) => {
            const blockKey = sectionKey ? `${sectionKey}:b${index}` : `b${index}`;
            return (
              <Fragment key={`${block.label}-${index}`}>
                {index > 0 ? <View style={styles.blockDivider} /> : null}
                <WorkoutBlockCard
                  block={block}
                  blockIndex={index}
                  blockKey={blockKey}
                  showTimer={showBlockTimers}
                  timerSessionKey={timerSessionKey}
                  timerCompleted={Boolean(completedTimerBlocks?.has(blockKey))}
                  renderBlockResults={renderBlockResults}
                  {...itemProps}
                />
                {renderAfterBlock ? renderAfterBlock(blockKey, index, block.label) : null}
              </Fragment>
            );
          })}
        </View>
      ) : showChecklist && sectionKey && (onToggleItem || completedItems?.[`${sectionKey}:text`]) ? (
        <Pressable
          onPress={() => onToggleItem?.(`${sectionKey}:text`)}
          disabled={!onToggleItem}
          style={[styles.plainCheckRow, completedItems?.[`${sectionKey}:text`] && styles.itemRowChecked]}
        >
          <View style={[styles.checkbox, completedItems?.[`${sectionKey}:text`] && styles.checkboxChecked]}>
            {completedItems?.[`${sectionKey}:text`] ? <Text style={styles.checkmark}>✓</Text> : null}
          </View>
          <Text style={styles.paragraph}>{plain?.body ?? content}</Text>
        </Pressable>
      ) : (
        <Text style={styles.paragraph}>{plain?.body ?? content}</Text>
      )}

      {plain ? (
        <FreeTextVideoChips
          videos={plain.videos}
          videoKeyPrefix={sectionKey ? `${sectionKey}:text` : undefined}
          activeExerciseName={activeExerciseName}
          activeVideoKey={activeVideoKey}
          onExercisePress={onExercisePress}
          renderExerciseVideo={renderExerciseVideo}
        />
      ) : null}

      {!structured && sectionKey && renderExerciseLoad
        ? renderExerciseLoad(`${sectionKey}:text`, title)
        : null}
      {!structured && sectionKey && renderBlockResults ? renderBlockResults(`${sectionKey}:text`) : null}
      {!structured && sectionKey && renderAfterBlock ? renderAfterBlock(`${sectionKey}:text`, 0, title) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: 0,
    padding: 0,
    backgroundColor: 'transparent',
    borderColor: 'transparent',
    borderWidth: 0,
    borderRadius: 0,
    shadowOpacity: 0,
    elevation: 0,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 14,
  },
  headerTitle: {
    fontFamily: fontUiSemibold,
    fontWeight: 'normal',
    color: colors.text,
    fontSize: 18,
    lineHeight: 24,
    flex: 1,
  },
  sectionMark: {
    padding: 4,
  },
  paragraph: {
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: colors.textSecondary,
    fontSize: 15,
    lineHeight: 22,
  },
  blocks: {
    gap: 14,
  },
  blockDivider: {
    height: 0,
  },
  blockCard: {
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(0, 184, 212, 0.34)',
    borderRadius: 16,
    padding: 14,
    backgroundColor: 'rgba(0, 184, 212, 0.035)',
    boxShadow: '0 0 16px rgba(0, 184, 212, 0.16)',
  },
  blockCardDone: {
    borderColor: 'rgba(47, 158, 98, 0.38)',
    backgroundColor: 'rgba(72, 187, 120, 0.12)',
    boxShadow: '0 0 16px rgba(47, 158, 98, 0.16)',
  },
  blockHeader: {
    gap: 4,
  },
  blockHeaderTop: {
    gap: 2,
  },
  blockLabel: {
    fontFamily: fontUiSemibold,
    fontWeight: 'normal',
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 14,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  blockTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  blockTitleText: {
    flex: 1,
    minWidth: 0,
    fontFamily: fontUiSemibold,
    fontWeight: 'normal',
    color: colors.text,
    fontSize: 16,
    lineHeight: 22,
  },
  roundsBadge: {
    flexDirection: 'row',
    alignItems: 'baseline',
    flexShrink: 0,
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: borderRadius.sm,
    backgroundColor: withAlpha(colors.accent, '18'),
  },
  roundsValue: {
    fontFamily: fontUiSemibold,
    fontWeight: 'normal',
    color: colors.text,
    fontSize: 20,
    lineHeight: 24,
  },
  roundsUnit: {
    fontFamily: fontUiSemibold,
    fontWeight: 'normal',
    color: colors.text,
    fontSize: 15,
    lineHeight: 20,
  },
  blockInstruction: {
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: brandColor('body', '#C5CAD3'),
    fontSize: 14,
    lineHeight: 20,
  },
  timingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: 2,
  },
  timingValue: {
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: brandColor('body', '#C5CAD3'),
    fontSize: 13,
    lineHeight: 18,
  },
  timingUnit: {
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  timingHint: {
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  itemsList: {
    marginTop: 4,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: brandColor('cardBorder', '#2C313A'),
  },
  itemRowPressed: {
    opacity: 0.85,
  },
  itemRowActive: {
    backgroundColor: withAlpha(colors.accent, '10'),
  },
  itemRowChecked: {
    backgroundColor: 'transparent',
  },
  itemCheckbox: {
    flexShrink: 0,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: brandColor('inactive', '#3A4150'),
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  checkmark: {
    color: colors.black,
    fontWeight: '700',
    fontSize: 12,
  },
  plainCheckRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  itemMainLine: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemNamePressable: {
    flex: 1,
    minWidth: 0,
  },
  itemName: {
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: colors.text,
    fontSize: 15,
    lineHeight: 20,
  },
  itemNameChecked: {
    color: colors.textMuted,
  },
  itemMetricInline: {
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 0,
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: brandColor('body', '#C5CAD3'),
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'right',
  },
  itemIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  itemIconBtn: {
    width: 30,
    height: 30,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.surfaceLight,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemIconBtnActive: {
    backgroundColor: colors.surface,
    borderColor: colors.textMuted,
  },
  itemIconBtnMuted: {
    opacity: 0.5,
  },
  itemBullet: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.textMuted,
  },
  noteCard: {
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(0, 184, 212, 0.34)',
    borderRadius: 16,
    padding: 14,
    backgroundColor: 'rgba(0, 184, 212, 0.035)',
    boxShadow: '0 0 16px rgba(0, 184, 212, 0.16)',
  },
  noteTitle: {
    fontFamily: fontUiSemibold,
    fontWeight: 'normal',
    color: colors.text,
    fontSize: 16,
    lineHeight: 22,
  },
  noteTitleWithBody: {
    marginBottom: 2,
  },
  noteDetail: {
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: brandColor('body', '#C5CAD3'),
    fontSize: 14,
    lineHeight: 20,
  },
  noteText: {
    fontFamily: fontUiRegular,
    fontWeight: 'normal',
    color: colors.text,
    fontSize: 15,
    lineHeight: 22,
  },
  textVideos: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  textVideoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    borderRadius: borderRadius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surfaceLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    maxWidth: '100%',
  },
  textVideoChipActive: {
    backgroundColor: colors.surface,
  },
  textVideoChipText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
    flexShrink: 1,
  },
});
