import { fetchTeamStaffProfiles } from '@/lib/athleteService';
import {
  fetchTrainerProfessionalProfile,
  TRAINER_MODALITY_OPTIONS,
  type TrainerModality,
} from '@/lib/trainerProfessionalProfile';
import { fetchTrainerOverview } from '@/lib/trainerOverview';
import type { AthleteSummary } from '@/lib/types';

export interface TrainerDirectoryRow {
  trainer: AthleteSummary;
  specialty?: string;
  modality?: TrainerModality;
  modalityLabel: string;
  totalClients: number;
  activeClients: number;
  needsAttention: number;
}

export interface TrainerDirectory {
  rows: TrainerDirectoryRow[];
  totals: {
    trainers: number;
    clients: number;
    activeClients: number;
    needsAttention: number;
  };
}

function modalityLabel(modality?: TrainerModality) {
  return TRAINER_MODALITY_OPTIONS.find((option) => option.value === modality)?.label ?? 'Sin definir';
}

/** Entrenadores del equipo, con los clientes y la ficha profesional de cada uno. */
export async function fetchTrainerDirectory(): Promise<TrainerDirectory> {
  const staff = await fetchTeamStaffProfiles();
  const trainers = staff.filter((member) => member.role === 'entrenador');

  const rows = await Promise.all(
    trainers.map(async (trainer) => {
      const [overview, professional] = await Promise.all([
        fetchTrainerOverview(trainer.id),
        fetchTrainerProfessionalProfile(trainer.id),
      ]);

      return {
        trainer,
        specialty: professional.data.specialty,
        modality: professional.data.modality,
        modalityLabel: modalityLabel(professional.data.modality),
        totalClients: overview.totalClients,
        activeClients: overview.activeClients,
        needsAttention: overview.needsAttention,
      } satisfies TrainerDirectoryRow;
    }),
  );

  rows.sort((a, b) => a.trainer.name.localeCompare(b.trainer.name, 'es'));

  return {
    rows,
    totals: {
      trainers: rows.length,
      clients: rows.reduce((sum, row) => sum + row.totalClients, 0),
      activeClients: rows.reduce((sum, row) => sum + row.activeClients, 0),
      needsAttention: rows.reduce((sum, row) => sum + row.needsAttention, 0),
    },
  };
}
