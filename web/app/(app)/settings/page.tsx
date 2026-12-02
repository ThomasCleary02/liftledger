"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useAuth } from "../../../providers/Auth";
import { deleteUserAccount } from "../../../lib/firestore/account";
import { accountService, app } from "../../../lib/firebase";
import { deleteAvatarFile } from "../../../lib/avatar";
import { UnitSystem, ThemePreference, RestTimerSeconds, DefaultChartView, CardioPrDisplay, resolveCardioPrDisplay, type CardioPrDisplayByActivity } from "@liftledger/shared/preferences";
import { CARDIO_ACTIVITY_LABELS } from "@liftledger/shared/cardio";
import { usePreferences } from "../../../lib/hooks/usePreferences";
import {
  Scale,
  LogOut,
  Trash2,
  ChevronRight,
  Star,
  List,
  FileText,
  Plus,
  Pencil,
  Moon,
  Clock,
  Download,
  Upload,
  Weight,
  Bell,
  Lightbulb,
  BarChart3,
  Link2,
  Timer,
  HeartPulse,
} from "lucide-react";
import { toast } from "../../../lib/toast";
import { logger } from "../../../lib/logger";
import { ConfirmDialog } from "../../../components/ConfirmDialog";
import { FullScreenSheet } from "../../../components/FullScreenSheet";
import { TipsSheet } from "../../../components/TipsSheet";
import { getFavoriteExercises, toggleFavoriteExercise, getTrackedExercises, setTrackedExercises as persistTrackedExercises, getAccountSummary } from "../../../lib/firestore/account";
import { type ExerciseDoc } from "../../../lib/firestore/exercises";
import { FavoritesModal } from "../../../components/FavoritesModal";
import { MyExercisesModal } from "../../../components/MyExercisesModal";
import { getAllExercises } from "../../../lib/firestore/exercises";
import {
  listTemplates,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  type WorkoutTemplate
} from "../../../lib/firestore/workoutTemplates";
import { listDays } from "../../../lib/firestore/days";
import { summarizeLoggedExercises, type LoggedExerciseSummary } from "@liftledger/shared";
import { daysToCsv, downloadCsv } from "../../../lib/exportDaysCsv";
import { Exercise } from "../../../lib/firestore/workouts";
import StrengthSetInput from "../../../components/StrengthSetInput";
import CardioInput, { CardioData } from "../../../components/CardioInput";
import {
  formatWeightInput,
  formatDistanceInput,
  formatCardioDurationInput,
  parseCardioDurationMinutes,
  cardioMinutesToSeconds,
  toStoredWeight,
  toStoredDistance,
} from "../../../lib/utils/units";
import {
  inferCardioActivityType,
  resolveCardioActivityType,
  type CardioActivityType,
} from "@liftledger/shared";
import { isAdminEmail } from "../../../lib/admin";

export default function Settings() {
  const router = useRouter();
  const pathname = usePathname();
  const { signOutUser, user, loading: authLoading } = useAuth();
  const isAdmin = isAdminEmail(user?.email);
  const [unitsModalOpen, setUnitsModalOpen] = useState(false);
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [restModalOpen, setRestModalOpen] = useState(false);
  const [bodyweightModalOpen, setBodyweightModalOpen] = useState(false);
  const [prNotifyModalOpen, setPrNotifyModalOpen] = useState(false);
  const [chartViewModalOpen, setChartViewModalOpen] = useState(false);
  const [supersetsModalOpen, setSupersetsModalOpen] = useState(false);
  const [cardioPrDisplayModalOpen, setCardioPrDisplayModalOpen] = useState(false);
  const {
    units,
    theme,
    restTimerSeconds,
    trackBodyweight,
    prNotifications,
    defaultChartView,
    enableSupersets,
    cardioPrDisplay,
    cardioPrDisplayByActivity,
    updateUnits,
    updateTheme,
    updateRestTimer,
    updateTrackBodyweight,
    updatePRNotifications,
    updateChartView,
    updateEnableSupersets,
    updateCardioPrDisplay,
    updateCardioPrDisplayByActivity,
  } = usePreferences();

  // Add state for confirmations
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [deleteAccountConfirmOpen, setDeleteAccountConfirmOpen] = useState(false);

  // Add state in the component
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [tipsOpen, setTipsOpen] = useState(false);
  const [favoriteExercises, setFavoriteExercises] = useState<ExerciseDoc[]>([]);
  const [loadingFavorites, setLoadingFavorites] = useState(false);

  // Add state for My Exercises
  const [myExercisesOpen, setMyExercisesOpen] = useState(false);
  const [trackedExerciseIds, setTrackedExerciseIds] = useState<string[]>([]);
  const [allExercises, setAllExercises] = useState<ExerciseDoc[]>([]);
  const [loggedSummaries, setLoggedSummaries] = useState<LoggedExerciseSummary[]>([]);
  const [loadingExercises, setLoadingExercises] = useState(false);
  const [loadingLoggedHistory, setLoadingLoggedHistory] = useState(false);

  // Add state for Workout Templates
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [showCreateTemplate, setShowCreateTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState("");
  const [editingTemplate, setEditingTemplate] = useState<WorkoutTemplate | null>(null);
  const [templateExercises, setTemplateExercises] = useState<Exercise[]>([]);
  const [templateName, setTemplateName] = useState("");
  const [favoriteCount, setFavoriteCount] = useState(0);
  const [trackedCount, setTrackedCount] = useState(0);
  const searchParams = useSearchParams();

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.replace("/login");
      return;
    }
    getAccountSummary()
      .then((summary) => {
        setFavoriteCount(summary.favoriteExercises.length);
        setTrackedCount(summary.trackedExercises.length);
      })
      .catch(() => undefined);
    void listTemplates()
      .then((templateList) => setTemplates(templateList))
      .catch(() => undefined);
  }, [user, router, authLoading]);

  const handleSignOut = () => {
    setSignOutConfirmOpen(true);
  };

  const handleSignOutConfirm = () => {
    setSignOutConfirmOpen(false);
    signOutUser();
        toast.success("Signed out");
  };

  const handleDeleteAccount = () => {
    setDeleteAccountConfirmOpen(true);
  };

  const handleDeleteAccountConfirm = () => {
    setDeleteAccountConfirmOpen(false);
    const current = user;
    if (!current) return;
    const lastSignIn = current.metadata.lastSignInTime
      ? new Date(current.metadata.lastSignInTime).getTime()
      : 0;
    if (!lastSignIn || Date.now() - lastSignIn > 5 * 60 * 1000) {
      toast.error("Sign in again, then delete your account.");
      return;
    }
    accountService
      .setPhotoURL(null)
      .then(() => deleteAvatarFile(app, current.uid))
      .then(() => deleteUserAccount())
      .then(() => {
        toast.success("Account deleted");
      })
      .catch((error: unknown) => {
        logger.error("Failed to delete account", error);
        const code = typeof error === "object" && error && "code" in error ? String((error as { code: string }).code) : "";
        if (code === "auth/requires-recent-login") {
          toast.error("Sign in again, then delete your account.");
          return;
        }
        const message = error instanceof Error ? error.message : "Failed to delete account";
        toast.error(message);
      });
  };

  // Add function to load favorites
  const loadFavorites = useCallback(async () => {
    if (!user) return;
    setLoadingFavorites(true);
    try {
      const favIds = await getFavoriteExercises();
      const catalog = await getAllExercises();
      const byId = new Map(catalog.map((ex) => [ex.id, ex]));
      const validExercises = favIds.map((id) => byId.get(id)).filter(Boolean) as ExerciseDoc[];
      setAllExercises(catalog);
      setFavoriteExercises(validExercises);
      setFavoriteCount(validExercises.length);
    } catch (error) {
      console.error("Failed to load favorites", error);
      toast.error("Failed to load favorites");
    } finally {
      setLoadingFavorites(false);
    }
  }, [user]);

  // Add function to load tracked exercises
  const loadTrackedExercises = useCallback(async () => {
    if (!user) return;
    setLoadingExercises(true);
    setLoadingLoggedHistory(true);
    try {
      const [tracked, all, days] = await Promise.all([
        getTrackedExercises(),
        getAllExercises(),
        listDays({ limit: 1000, order: "desc" }),
      ]);
      setTrackedExerciseIds(tracked);
      setTrackedCount(tracked.length);
      setAllExercises(all);
      setLoggedSummaries(summarizeLoggedExercises(days, all));
    } catch (error) {
      console.error("Failed to load exercises", error);
      toast.error("Failed to load exercises");
    } finally {
      setLoadingExercises(false);
      setLoadingLoggedHistory(false);
    }
  }, [user]);

  useEffect(() => {
    if (searchParams.get("myExercises") === "1") {
      setMyExercisesOpen(true);
      void loadTrackedExercises();
    }
  }, [searchParams, loadTrackedExercises]);

  // Add function to load templates
  const loadTemplates = useCallback(async () => {
    if (!user) return;
    setLoadingTemplates(true);
    try {
      const templateList = await listTemplates();
      setTemplates(templateList);
    } catch (error) {
      console.error("Failed to load templates", error);
      toast.error("Failed to load templates");
    } finally {
      setLoadingTemplates(false);
    }
  }, [user]);

  // Add function to create template from current workout
  const handleCreateTemplate = async () => {
    if (!newTemplateName.trim()) {
      toast.error("Enter a template name");
      return;
    }
    // This will be called from the workout page, so we'll handle it differently
    // For now, just show the modal
    setShowCreateTemplate(true);
  };

  // Add function to delete template
  const handleDeleteTemplate = async (templateId: string) => {
    try {
      await deleteTemplate(templateId);
      await loadTemplates();
      toast.success("Template deleted");
    } catch (error) {
      console.error("Failed to delete template", error);
      toast.error("Failed to delete template");
    }
  };

  const handleCreateNewTemplate = () => {
    setEditingTemplate(null);
    setTemplateName("");
    setTemplateExercises([]);
    setShowCreateTemplate(true);
  };

  const handleEditTemplate = (template: WorkoutTemplate) => {
    setEditingTemplate(template);
    setTemplateName(template.name);
    setTemplateExercises(template.exercises.map(ex => ({ ...ex }))); // Deep copy
    setShowCreateTemplate(true);
  };

  const handleSaveTemplate = async (name: string, exercises: Exercise[]) => {
    if (!name.trim()) {
      toast.error("Enter a template name");
      return;
    }
    if (exercises.length === 0) {
      toast.error("Add at least one exercise to the template");
      return;
    }

    try {
      if (editingTemplate) {
        await updateTemplate(editingTemplate.id, {
          name: name.trim(),
          exercises: exercises,
        });
        toast.success("Template updated");
      } else {
        await createTemplate({
          name: name.trim(),
          exercises: exercises,
        });
        toast.success("Template created");
      }
      setShowCreateTemplate(false);
      setEditingTemplate(null);
      setTemplateName("");
      setTemplateExercises([]);
      await loadTemplates();
    } catch (error) {
      console.error("Failed to save template", error);
      toast.error("Failed to save template");
    }
  };

  // Add function to remove favorite
  const handleRemoveFavorite = async (exerciseId: string) => {
    try {
      await toggleFavoriteExercise(exerciseId);
      await loadFavorites();
      toast.success("Removed from favorites");
    } catch (error) {
      console.error("Failed to remove favorite", error);
      toast.error("Failed to remove favorite");
    }
  };

  const handleAddFavorite = async (exerciseId: string) => {
    try {
      const nowFavorite = await toggleFavoriteExercise(exerciseId);
      await loadFavorites();
      toast.success(nowFavorite ? "Added to favorites" : "Removed from favorites");
    } catch (error) {
      console.error("Failed to update favorite", error);
      toast.error("Failed to update favorite");
    }
  };

  const handleSaveTrackedExercises = async (exerciseIds: string[]) => {
    try {
      await persistTrackedExercises(exerciseIds);
      setTrackedExerciseIds(exerciseIds);
      setTrackedCount(exerciseIds.length);
      toast.success("Tracked exercises updated");
    } catch (error) {
      logger.error("Failed to save tracked exercises", error);
      toast.error("Failed to save tracked exercises");
      throw error;
    }
  };

  const getUnitLabel = (unit: UnitSystem) => {
    return unit === "imperial" ? "Imperial (lb, mi)" : "Metric (kg, km)";
  };

  const getThemeLabel = (value: ThemePreference) => {
    if (value === "system") return "Match device";
    if (value === "dark") return "Dark";
    return "Light";
  };

  const getRestLabel = (seconds: RestTimerSeconds) => {
    if (seconds === 0) return "Off";
    return `${seconds / 60} min`;
  };

  const getChartViewLabel = (view: DefaultChartView) => {
    if (view === "week") return "Rolling 7 days";
    if (view === "year") return "Last year";
    return "Last 30 days";
  };

  const getCardioPrDisplayLabel = (value: CardioPrDisplay) => {
    if (value === "pace") return "Pace only";
    if (value === "distance") return "Distance only";
    return "Pace and distance";
  };

  const cardioPrSettingsSubtitle = (() => {
    const keys = ["run", "walk", "hike", "bike", "row"] as const;
    const overrides = keys.filter((k) => cardioPrDisplayByActivity?.[k]).length;
    if (overrides === 0) return `Default: ${getCardioPrDisplayLabel(cardioPrDisplay)}`;
    return `${overrides} activity override${overrides === 1 ? "" : "s"} · default ${getCardioPrDisplayLabel(cardioPrDisplay)}`;
  })();

  const setActivityCardioPrDisplay = async (
    activity: keyof CardioPrDisplayByActivity,
    value: CardioPrDisplay
  ) => {
    const next: CardioPrDisplayByActivity = { ...cardioPrDisplayByActivity };
    if (value === cardioPrDisplay) {
      delete next[activity];
    } else {
      next[activity] = value;
    }
    await updateCardioPrDisplayByActivity(next);
  };

  const handleExportCsv = async () => {
    try {
      const days = await listDays({ limit: 2000, order: "asc" });
      downloadCsv(`liftledger-${new Date().toISOString().slice(0, 10)}.csv`, daysToCsv(days, units));
      toast.success("Export downloaded");
    } catch (error) {
      logger.error("Failed to export workouts", error);
      toast.error("Failed to export workouts");
    }
  };

  if (authLoading || !user) {
    return (
      <div className="flex h-full flex-col overflow-hidden bg-gray-50">
        <header className="flex-shrink-0 border-b border-gray-200 bg-white">
          <div className="px-4 py-4 md:px-8 md:py-6">
            <div className="mx-auto max-w-4xl">
              <p className="kicker mb-1">App</p>
              <h1 className="mb-2 text-2xl font-semibold text-gray-900 md:text-3xl">Settings</h1>
              <p className="text-sm text-gray-500">Units, templates, and account</p>
            </div>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="container mx-auto space-y-4 px-4 py-6 md:max-w-4xl md:px-8">
            <div className="h-24 animate-pulse rounded-md bg-gray-200" />
            <div className="h-64 animate-pulse rounded-md bg-gray-200" />
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden bg-gray-50">
      {/* Fixed Header */}
      <header className="flex-shrink-0 border-b border-gray-200 bg-white">
        <div className="px-4 py-4 md:px-8 md:py-6">
        <div className="mx-auto max-w-4xl">
          <p className="kicker mb-1">App</p>
          <h1 className="mb-2 text-2xl font-semibold text-gray-900 md:text-3xl">Settings</h1>
          <p className="text-sm text-gray-500">Units, templates, and account</p>
          </div>
        </div>
      </header>

      {/* Scrollable Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="container mx-auto px-4 py-6 md:px-8 md:max-w-4xl">
        <div className="space-y-6">
          {/* Account Section */}
          <section>
            <h2 className="kicker mb-3">You</h2>
            <div className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-[0_1px_0_rgb(20_83_45/0.08)]">
              <Link
                href="/settings/account"
                prefetch
                className="flex w-full items-center justify-between px-5 py-4 transition-colors hover:bg-gray-50"
              >
                <div className="min-w-0 text-left">
                  <p className="font-semibold text-gray-900">Sign-in</p>
                  <p className="truncate font-mono text-sm text-gray-500">
                    {user?.email || "Email for this login"}
                  </p>
                </div>
                <ChevronRight className="h-5 w-5 text-gray-400" />
              </Link>
            </div>
          </section>

          {/* Preferences Section */}
          <section>
            <h2 className="kicker mb-3">Preferences</h2>
            <div className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-[0_1px_0_rgb(20_83_45/0.08)]">
              <SettingItem
                icon={Scale}
                title="Units"
                subtitle={getUnitLabel(units)}
                onClick={() => setUnitsModalOpen(true)}
              />
              <SettingItem
                icon={Moon}
                title="Theme"
                subtitle={getThemeLabel(theme)}
                onClick={() => setThemeModalOpen(true)}
              />
              <SettingItem
                icon={Bell}
                title="PR notifications"
                subtitle={prNotifications ? "Notify on new PRs" : "Off"}
                onClick={() => setPrNotifyModalOpen(true)}
              />
              <SettingItem
                icon={Timer}
                title="Cardio PR display"
                subtitle={cardioPrSettingsSubtitle}
                onClick={() => setCardioPrDisplayModalOpen(true)}
              />
              <SettingItem
                icon={Weight}
                title="Bodyweight tracking"
                subtitle={trackBodyweight ? "On — one weigh-in per day" : "Off"}
                onClick={() => setBodyweightModalOpen(true)}
              />
              <SettingItem
                icon={Download}
                title="Export workouts"
                subtitle="Download a CSV of your training log"
                onClick={handleExportCsv}
              />
              <SettingItem
                icon={Upload}
                title="Import workouts"
                subtitle="CSV, paste, or starters. Undo lives on the import screen."
                href="/settings/import"
              />
              {isAdmin ? (
                <SettingItem
                  icon={HeartPulse}
                  title="Health ingest"
                  subtitle="Owner-only — uid + ingest URL for Shortcuts"
                  href="/settings/health-sync"
                />
              ) : null}
              <SettingItem
                icon={Star}
                title="Favorite exercises"
                subtitle={`${favoriteExercises.length || favoriteCount} favorites`}
                onClick={() => {
                  setFavoritesOpen(true);
                  loadFavorites();
                }}
              />
              <SettingItem
                icon={List}
                title="My exercises"
                subtitle={`${trackedExerciseIds.length || trackedCount} exercises tracked for PRs`}
                onClick={() => {
                  setMyExercisesOpen(true);
                  loadTrackedExercises();
                }}
              />
              <SettingItem
                icon={FileText}
                title="Workout templates"
                subtitle={`${templates.length} template${templates.length !== 1 ? "s" : ""}`}
                onClick={() => {
                  setTemplatesOpen(true);
                  loadTemplates();
                }}
              />
              <SettingItem
                icon={Lightbulb}
                title="Tips"
                subtitle="Search ranking, supersets, analytics quirks"
                onClick={() => setTipsOpen(true)}
              />
            </div>
          </section>

          <section>
            <h2 className="kicker mb-3">Training extras</h2>
            <div className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-[0_1px_0_rgb(20_83_45/0.08)]">
              <SettingItem
                icon={BarChart3}
                title="Default analytics period"
                subtitle={getChartViewLabel(defaultChartView)}
                onClick={() => setChartViewModalOpen(true)}
              />
              <SettingItem
                icon={Clock}
                title="Rest timer"
                subtitle={getRestLabel(restTimerSeconds)}
                onClick={() => setRestModalOpen(true)}
              />
              <SettingItem
                icon={Link2}
                title="Supersets"
                subtitle={enableSupersets ? "On — link icon on day log" : "Off"}
                onClick={() => setSupersetsModalOpen(true)}
              />
            </div>
          </section>

          {/* Modals */}
          <FavoritesModal
            open={favoritesOpen}
            favoriteExercises={favoriteExercises}
            allExercises={allExercises}
            loading={loadingFavorites}
            onClose={() => setFavoritesOpen(false)}
            onRemoveFavorite={handleRemoveFavorite}
            onAddFavorite={handleAddFavorite}
          />

          {/* My Exercises Modal */}
          <MyExercisesModal
            open={myExercisesOpen}
            trackedExercises={trackedExerciseIds}
            allExercises={allExercises}
            loggedSummaries={loggedSummaries}
            historyLoading={loadingLoggedHistory}
            loading={loadingExercises}
            onClose={() => setMyExercisesOpen(false)}
            onSave={handleSaveTrackedExercises}
          />

          {/* Workout Templates Modal */}
          <TemplatesModal
            open={templatesOpen}
            templates={templates}
            loading={loadingTemplates}
            onClose={() => setTemplatesOpen(false)}
            onDelete={handleDeleteTemplate}
            onRefresh={loadTemplates}
            onEdit={handleEditTemplate}
            onCreate={handleCreateNewTemplate}
          />

          <TipsSheet open={tipsOpen} onClose={() => setTipsOpen(false)} />

          {/* Session */}
          <section>
            <h2 className="kicker mb-3">Account actions</h2>
            <div className="overflow-hidden rounded-md border border-gray-200 bg-white shadow-[0_1px_0_rgb(20_83_45/0.08)]">
              <SettingItem
                icon={LogOut}
                title="Sign Out"
                subtitle="Sign out of your account"
                onClick={handleSignOut}
                danger
              />
              <SettingItem
                icon={Trash2}
                title="Delete Account"
                subtitle="Permanently delete your account and data"
                onClick={handleDeleteAccount}
                danger
              />
            </div>
          </section>

          {/* App Info */}
          <div className="py-6 text-center">
            <p className="text-sm text-gray-400">LiftLedger v3.3.5</p>
          </div>
          </div>
        </div>
      </main>

      {/* Modals */}
      <ChoiceModal
        open={unitsModalOpen}
        onClose={() => setUnitsModalOpen(false)}
        title="Units"
        description="Choose your preferred unit system"
        current={units}
        onSave={updateUnits}
        options={[
          { value: "imperial", label: "Imperial", description: "Pounds (lb), Miles (mi)" },
          { value: "metric", label: "Metric", description: "Kilograms (kg), Kilometers (km)" },
        ]}
      />
      <ChoiceModal
        open={themeModalOpen}
        onClose={() => setThemeModalOpen(false)}
        title="Theme"
        description="Light, dark, or match your device."
        current={theme}
        onSave={updateTheme}
        options={[
          { value: "system", label: "Match device", description: "Follow your phone or computer" },
          { value: "light", label: "Light", description: "Always light" },
          { value: "dark", label: "Dark", description: "Always dark" },
        ]}
      />
      <ChoiceModal
        open={restModalOpen}
        onClose={() => setRestModalOpen(false)}
        title="Rest timer"
        description="Starts when you add another set. Off by default — most logging happens after batches of sets."
        current={restTimerSeconds}
        onSave={(value) => updateRestTimer(value as RestTimerSeconds)}
        options={[
          { value: 0 as RestTimerSeconds, label: "Off", description: "No timer between sets" },
          { value: 60 as RestTimerSeconds, label: "1 minute" },
          { value: 90 as RestTimerSeconds, label: "90 seconds" },
          { value: 120 as RestTimerSeconds, label: "2 minutes" },
          { value: 180 as RestTimerSeconds, label: "3 minutes" },
        ]}
      />
      <ChoiceModal
        open={chartViewModalOpen}
        onClose={() => setChartViewModalOpen(false)}
        title="Default analytics period"
        description="Opening period for Analytics Overview / Strength / Cardio. PRs stay all-time."
        current={defaultChartView}
        onSave={(value) => void updateChartView(value as DefaultChartView)}
        options={[
          { value: "week" as DefaultChartView, label: "Rolling 7 days", description: "Last 7 calendar days — not the Mon–Sun strip" },
          { value: "month" as DefaultChartView, label: "Last 30 days", description: "Default" },
          { value: "year" as DefaultChartView, label: "Last year", description: "Past 12 months" },
        ]}
      />
      <ChoiceModal
        open={supersetsModalOpen}
        onClose={() => setSupersetsModalOpen(false)}
        title="Supersets"
        description="Show a link icon on the day log to pair lifts. Off by default to keep logging calm."
        current={enableSupersets ? "on" : "off"}
        onSave={(value) => void updateEnableSupersets(value === "on")}
        options={[
          { value: "off", label: "Off", description: "Hide pair controls (existing pairs can still be unlinked)" },
          { value: "on", label: "On", description: "Show link icons between exercises" },
        ]}
      />
      <ChoiceModal
        open={bodyweightModalOpen}
        onClose={() => setBodyweightModalOpen(false)}
        title="Bodyweight tracking"
        description="Log one scale reading per day and see the trend in analytics. Off by default."
        current={trackBodyweight ? "on" : "off"}
        onSave={(value) => void updateTrackBodyweight(value === "on")}
        options={[
          { value: "off", label: "Off", description: "Hide weight from the log and analytics" },
          { value: "on", label: "On", description: "One weigh-in on each day" },
        ]}
      />
      <ChoiceModal
        open={prNotifyModalOpen}
        onClose={() => setPrNotifyModalOpen(false)}
        title="PR notifications"
        description="Show a short alert when you set a personal record."
        current={prNotifications ? "on" : "off"}
        onSave={(value) => void updatePRNotifications(value === "on")}
        options={[
          { value: "on", label: "On", description: "Show PR alerts" },
          { value: "off", label: "Off", description: "No alerts" },
        ]}
      />
      <FullScreenSheet
        open={cardioPrDisplayModalOpen}
        title="Cardio PR display"
        onClose={() => setCardioPrDisplayModalOpen(false)}
        footer={null}
      >
        <div className="space-y-5">
          <p className="text-sm text-gray-500">
            Choose pace, distance, or both per activity. Run and walk stay separate — treadmill run pace is not mixed with walk distance.
          </p>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Default</p>
            <div className="flex gap-1 rounded-lg bg-gray-100 p-1">
              {(["both", "pace", "distance"] as CardioPrDisplay[]).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => void updateCardioPrDisplay(opt)}
                  className={`flex-1 rounded-md py-2 text-xs font-semibold capitalize ${
                    cardioPrDisplay === opt ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Per activity</p>
            {(["run", "walk", "hike", "bike", "row"] as const).map((activity) => {
              const current = resolveCardioPrDisplay(
                { cardioPrDisplay, cardioPrDisplayByActivity },
                activity
              );
              return (
                <div key={activity}>
                  <p className="mb-1.5 text-sm font-semibold text-gray-900">
                    {CARDIO_ACTIVITY_LABELS[activity]}
                  </p>
                  <div className="flex gap-1 rounded-lg bg-gray-100 p-1">
                    {(["both", "pace", "distance"] as CardioPrDisplay[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => void setActivityCardioPrDisplay(activity, opt)}
                        className={`flex-1 rounded-md py-2 text-xs font-semibold capitalize ${
                          current === opt ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </FullScreenSheet>

      <ConfirmDialog
        open={signOutConfirmOpen}
        title="Sign Out"
        message="Are you sure you want to sign out?"
        confirmText="Sign Out"
        cancelText="Cancel"
        onConfirm={handleSignOutConfirm}
        onCancel={() => setSignOutConfirmOpen(false)}
      />

      <ConfirmDialog
        open={deleteAccountConfirmOpen}
        title="Delete Account"
        message="This will permanently delete your account and all your workout data. This action cannot be undone. Are you sure?"
        confirmText="Delete Account"
        cancelText="Cancel"
        danger
        onConfirm={handleDeleteAccountConfirm}
        onCancel={() => setDeleteAccountConfirmOpen(false)}
      />

      <TemplateEditorModal
        open={showCreateTemplate}
        templateName={templateName}
        templateExercises={templateExercises}
        onClose={() => {
          setShowCreateTemplate(false);
          setEditingTemplate(null);
          setTemplateName("");
          setTemplateExercises([]);
        }}
        onSave={handleSaveTemplate}
      />
    </div>
  );
}

function SettingItem({
  icon: Icon,
  title,
  subtitle,
  onClick,
  href,
  danger = false,
}: {
  icon: any;
  title: string;
  subtitle: string;
  onClick?: () => void;
  href?: string;
  danger?: boolean;
}) {
  const className = `flex w-full items-center px-5 py-4 transition-colors hover:bg-gray-50 ${
    danger ? "text-red-600" : ""
  }`;
  const inner = (
    <>
      <div className={`mr-4 rounded-full p-2 ${danger ? "bg-red-100" : "bg-gray-100"}`}>
        <Icon className={`h-5 w-5 ${danger ? "text-red-600" : "text-gray-700"}`} />
      </div>
      <div className="flex-1 text-left">
        <p className={`font-semibold ${danger ? "text-red-600" : "text-gray-900"}`}>{title}</p>
        <p className="text-sm text-gray-500">{subtitle}</p>
      </div>
      <ChevronRight className="h-5 w-5 text-gray-400" />
    </>
  );
  if (href) {
    return (
      <Link href={href} prefetch className={className}>
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className}>
      {inner}
    </button>
  );
}

function ChoiceModal<T extends string | number>({
  open,
  onClose,
  title,
  description,
  options,
  current,
  onSave,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  options: { value: T; label: string; description?: string }[];
  current: T;
  onSave: (value: T) => void;
}) {
  const [selected, setSelected] = useState<T>(current);
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  useEffect(() => {
    if (open) setSelected(current);
  }, [open, current]);

  const commit = () => {
    onSave(selectedRef.current);
    onClose();
  };

  return (
    <FullScreenSheet open={open} title={title} onClose={commit}>
      <p className="mb-4 text-gray-600">{description}</p>
      <div className="space-y-3" role="radiogroup" aria-label={title}>
        {options.map((option) => (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={selected === option.value}
            onClick={() => setSelected(option.value)}
            className={`flex w-full items-center rounded-md border-2 p-4 ${
              selected === option.value ? "border-brand bg-brand/10" : "border-gray-200 bg-gray-50"
            }`}
          >
            <div
              className={`mr-3 flex h-6 w-6 items-center justify-center rounded-full border-2 ${
                selected === option.value ? "border-brand" : "border-gray-300"
              }`}
            >
              {selected === option.value && <div className="h-3 w-3 rounded-full bg-brand/100" />}
            </div>
            <div className="flex-1 text-left">
              <p className="font-semibold text-gray-900">{option.label}</p>
              {option.description && <p className="text-sm text-gray-500">{option.description}</p>}
            </div>
          </button>
        ))}
      </div>
    </FullScreenSheet>
  );
}

function TemplatesModal({
  open,
  templates,
  loading,
  onClose,
  onDelete,
  onRefresh,
  onEdit,  // Add this
  onCreate, // Add this
}: {
  open: boolean;
  templates: WorkoutTemplate[];
  loading: boolean;
  onClose: () => void;
  onDelete: (id: string) => Promise<void>;
  onRefresh: () => Promise<void>;
  onEdit: (template: WorkoutTemplate) => void;  // Add this
  onCreate: () => void;  // Add this
}) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const handleDelete = (id: string) => {
    setPendingDeleteId(id);
  };

  const confirmDelete = async () => {
    if (!pendingDeleteId) return;
    const id = pendingDeleteId;
    setPendingDeleteId(null);
    setDeletingId(id);
    try {
      await onDelete(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <>
    <FullScreenSheet open={open} title="Workout templates" onClose={onClose} footer={null}>
        <div className="mb-4">
          <button
            type="button"
            onClick={onCreate}
            className="btn-primary flex w-full items-center justify-center gap-2"
          >
            <Plus className="h-5 w-5" />
            Create template
          </button>
        </div>

        <div>
          {loading ? (
            <p className="text-center text-gray-500 py-8">Loading templates...</p>
          ) : templates.length === 0 ? (
            <div className="text-center py-8">
              <FileText className="h-12 w-12 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">No templates yet</p>
              <p className="text-sm text-gray-400 mt-2">
                Click Create template to get started
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {templates.map((template) => (
                <div
                  key={template.id}
                  className="flex items-center justify-between rounded-md border border-gray-200 bg-gray-50 p-4"
                >
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900">{template.name}</h3>
                    <p className="text-sm text-gray-500 mt-1">
                      {template.exercises.length} exercise{template.exercises.length !== 1 ? 's' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onEdit(template)}
                      className="rounded-full bg-brand/10 p-2 text-blue-600 transition-colors hover:bg-blue-100"
                      title="Edit template"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(template.id)}
                      disabled={deletingId === template.id}
                      className="rounded-full bg-red-50 p-2 text-red-600 transition-colors hover:bg-red-100 disabled:opacity-50"
                      title="Delete template"
                    >
                      {deletingId === template.id ? (
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-red-600 border-t-transparent" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
    </FullScreenSheet>
      <ConfirmDialog
        open={Boolean(pendingDeleteId)}
        title="Delete template?"
        message="This cannot be undone."
        confirmText="Delete"
        danger
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}

function TemplateEditorModal({
  open,
  templateName: initialName,
  templateExercises: initialExercises,
  onClose,
  onSave,
}: {
  open: boolean;
  templateName: string;
  templateExercises: Exercise[];
  onClose: () => void;
  onSave: (name: string, exercises: Exercise[]) => Promise<void>; // Change this
}) {
  const { units } = usePreferences();
  const [name, setName] = useState(initialName);
  const [exercises, setExercises] = useState<Exercise[]>(initialExercises.map(ex => ({ ...ex })));
  const [selectedExercise, setSelectedExercise] = useState<{ id: string; name: string; modality: "strength" | "cardio" | "calisthenics" } | null>(null);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [allExercises, setAllExercises] = useState<ExerciseDoc[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [strengthSets, setStrengthSets] = useState<{ reps: string; weight: string; warmup?: boolean }[]>([{ reps: "10", weight: formatWeightInput(135, units) }]);
  const [cardioData, setCardioData] = useState<CardioData>({ duration: "30", distance: "", steps: "" });
  const [cardioActivityType, setCardioActivityType] = useState<CardioActivityType>("other");
  const [calisthenicsSets, setCalisthenicsSets] = useState<{ reps: string; duration?: string }[]>([{ reps: "10" }]);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setExercises(initialExercises.map(ex => ({ ...ex })));
      loadAllExercises();
    }
  }, [open, initialName, initialExercises]);

  const loadAllExercises = async () => {
    try {
      const all = await getAllExercises();
      setAllExercises(all);
    } catch (error) {
      console.error("Failed to load exercises", error);
    }
  };

  const handleExerciseSelect = (id: string, exerciseName: string, modality: "strength" | "cardio" | "calisthenics") => {
    setSelectedExercise({ id, name: exerciseName, modality });
    if (modality === "cardio") {
      setCardioActivityType(inferCardioActivityType(exerciseName, id));
      setCardioData({ duration: "30", distance: "", steps: "" });
    } else if (modality === "calisthenics") {
      setCalisthenicsSets([{ reps: "10" }]);
    } else {
      setStrengthSets([{ reps: "10", weight: formatWeightInput(135, units) }]);
    }
  };

  const startEditingExercise = (idx: number) => {
    const ex = exercises[idx];
    setEditingIndex(idx);
    setSelectedExercise({
      id: ex.exerciseId ?? "",
      name: ex.name,
      modality: ex.modality,
    });

    if (ex.modality === "strength") {
      setStrengthSets(
        ex.strengthSets?.map((s) => ({
          reps: String(s.reps),
          weight: formatWeightInput(s.weight, units),
          warmup: Boolean(s.warmup),
        })) ?? [{ reps: "10", weight: formatWeightInput(135, units) }]
      );
    } else if (ex.modality === "cardio") {
      setCardioActivityType(resolveCardioActivityType(ex.cardioData?.activityType, ex.name, ex.exerciseId));
      setCardioData({
        duration: ex.cardioData ? formatCardioDurationInput(ex.cardioData.duration) : "30",
        distance: ex.cardioData?.distance != null ? formatDistanceInput(ex.cardioData.distance, units) : "",
        steps: ex.cardioData?.steps != null ? String(ex.cardioData.steps) : "",
      });
    } else {
      setCalisthenicsSets(
        ex.calisthenicsSets?.map((s) => ({
          reps: String(s.reps),
          duration: s.duration != null ? String(s.duration) : undefined,
        })) ?? [{ reps: "10" }]
      );
    }
  };

  const addExercise = () => {
    if (!selectedExercise) return;

    let exercise: Exercise;

    if (selectedExercise.modality === "cardio") {
      const durationMinutes = parseCardioDurationMinutes(cardioData.duration);
      if (durationMinutes == null) return;
      const duration = cardioMinutesToSeconds(durationMinutes);
      const distanceDisplay = cardioData.distance ? Number(cardioData.distance) : undefined;
      const stepsCount = cardioData.steps ? Number(cardioData.steps) : undefined;

      const cardioPayload: {
        duration: number;
        activityType: typeof cardioActivityType;
        distance?: number;
        steps?: number;
        pace?: number;
      } = {
        duration,
        activityType: cardioActivityType,
      };

      if (cardioActivityType === "stair") {
        if (stepsCount && isFinite(stepsCount) && stepsCount > 0) {
          cardioPayload.steps = Math.round(stepsCount);
        }
      } else if (distanceDisplay && isFinite(distanceDisplay) && distanceDisplay > 0) {
        const distance = toStoredDistance(distanceDisplay, units);
        cardioPayload.distance = distance;
        if (duration > 0) cardioPayload.pace = duration / distance;
      }

      exercise = {
        exerciseId: selectedExercise.id,
        name: selectedExercise.name,
        modality: "cardio",
        cardioData: cardioPayload,
      };
    } else if (selectedExercise.modality === "calisthenics") {
      const sets = calisthenicsSets
        .map((s) => {
          const reps = Number(s.reps);
          const duration = s.duration ? Number(s.duration) : undefined;
          if (!isFinite(reps) || reps <= 0) return null;
          const setObj: { reps: number; duration?: number } = { reps };
          if (duration && isFinite(duration) && duration > 0) {
            setObj.duration = duration;
          }
          return setObj;
        })
        .filter((s): s is { reps: number; duration?: number } => s !== null);

      if (sets.length === 0) {
        toast.error("Add at least one valid set with reps.");
        return;
      }

      exercise = {
        exerciseId: selectedExercise.id,
        name: selectedExercise.name,
        modality: "calisthenics",
        calisthenicsSets: sets,
      };
    } else {
      const sets = strengthSets
        .map((s) => {
          const reps = Number(s.reps);
          const weight = Number(s.weight);
          if (!isFinite(reps) || reps <= 0 || !isFinite(weight) || weight < 0) return null;
          return { reps, weight: toStoredWeight(weight, units), ...(s.warmup ? { warmup: true as const } : {}) };
        })
        .filter((s): s is { reps: number; weight: number; warmup?: true } => s !== null);

      if (sets.length === 0) {
        toast.error("Add at least one valid set.");
        return;
      }

      exercise = {
        exerciseId: selectedExercise.id,
        name: selectedExercise.name,
        modality: "strength",
        strengthSets: sets,
      };
    }

    setExercises((prev) => {
      if (editingIndex !== null) {
        return prev.map((item, i) => (i === editingIndex ? exercise : item));
      }
      return [...prev, exercise];
    });
    setSelectedExercise(null);
    setEditingIndex(null);
  };

  const removeExercise = (idx: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== idx));
    setEditingIndex((prev) => (prev !== null && prev === idx ? null : prev !== null && prev > idx ? prev - 1 : prev));
    if (editingIndex === idx) {
      setSelectedExercise(null);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("Enter a template name");
      return;
    }
    if (exercises.length === 0) {
      toast.error("Add at least one exercise");
      return;
    }
    
    // Update parent state before calling onSave
    // We need to pass the values to the parent
    await onSave(name.trim(), exercises); // Pass the values
  };

  const filteredExercises = allExercises.filter(ex =>
    ex.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <FullScreenSheet
      open={open}
      title={initialName ? "Edit template" : "Create template"}
      onClose={() => {
        void handleSave();
      }}
      closeText="Save"
      footer={
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary flex-1 min-h-[48px]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              void handleSave();
            }}
            className="btn-primary flex-1 min-h-[48px]"
          >
            Save template
          </button>
        </div>
      }
    >
          <div className="mb-6">
            <label className="mb-2 block text-sm font-semibold text-gray-700">
              Template Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Leg Day, Chest Day"
              className="w-full rounded-md border border-gray-200 bg-gray-50 px-4 py-3 text-base outline-none focus:border-brand focus:bg-white"
            />
          </div>

          {/* Exercises List */}
          {exercises.length > 0 && (
            <div className="mb-6">
              <h3 className="mb-3 text-lg font-semibold text-gray-900">
                Exercises ({exercises.length})
              </h3>
              <div className="space-y-3">
                {exercises.map((ex, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-md border border-gray-200 bg-gray-50 p-4"
                  >
                    <div className="flex-1">
                      <h4 className="font-semibold text-gray-900">{ex.name}</h4>
                      <p className="text-sm text-gray-500 capitalize">{ex.modality}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => startEditingExercise(idx)}
                        className="rounded-full bg-brand/10 p-2 text-blue-600 hover:bg-blue-100"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => removeExercise(idx)}
                        className="rounded-full bg-red-50 p-2 text-red-600 hover:bg-red-100"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Add Exercise Section */}
          <div className="border-t pt-6">
            <h3 className="mb-4 text-lg font-semibold text-gray-900">Add exercise</h3>
            
            {!selectedExercise ? (
              <div>
                <input
                  type="text"
                  placeholder="Search exercises..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="mb-4 w-full rounded-md border border-gray-200 bg-gray-50 px-4 py-3 text-base outline-none focus:border-brand focus:bg-white"
                />
                <div className="max-h-60 overflow-y-auto space-y-2">
                  {filteredExercises.slice(0, 20).map((ex) => (
                    <button
                      key={ex.id}
                      onClick={() => handleExerciseSelect(ex.id, ex.name, ex.modality)}
                      className="w-full rounded-md border border-gray-200 bg-white p-3 text-left hover:border-brand hover:bg-brand/10"
                    >
                      <p className="font-semibold text-gray-900">{ex.name}</p>
                      <p className="text-xs text-gray-500 capitalize">{ex.modality}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h4 className="font-semibold text-gray-900">{selectedExercise.name}</h4>
                    <p className="text-sm text-gray-500 capitalize">{selectedExercise.modality}</p>
                  </div>
                  <button
                    onClick={() => {
                      setSelectedExercise(null);
                      setEditingIndex(null);
                    }}
                    className="rounded-full bg-gray-100 px-4 py-2 text-sm font-semibold text-gray-700"
                  >
                    Change
                  </button>
                </div>

                {/* Exercise input based on modality - simplified version */}
                {selectedExercise.modality === "strength" && (
                  <StrengthSetInput sets={strengthSets} onSetsChange={setStrengthSets} />
                )}

                {selectedExercise.modality === "cardio" && (
                  <CardioInput
                    data={cardioData}
                    onDataChange={setCardioData}
                    activityType={cardioActivityType}
                    onActivityTypeChange={setCardioActivityType}
                    exerciseName={selectedExercise.name}
                    exerciseId={selectedExercise.id}
                  />
                )}

                {selectedExercise.modality === "calisthenics" && (
                  <div className="space-y-2">
                    {calisthenicsSets.map((set, i) => (
                      <div key={i} className="flex gap-2">
                        <input
                          type="number"
                          placeholder="Reps"
                          value={set.reps}
                          onChange={(e) => {
                            const newSets = [...calisthenicsSets];
                            newSets[i].reps = e.target.value;
                            setCalisthenicsSets(newSets);
                          }}
                          className="flex-1 rounded-md border border-gray-200 px-3 py-2 text-base"
                        />
                        <button
                          onClick={() => setCalisthenicsSets(calisthenicsSets.filter((_, idx) => idx !== i))}
                          className="rounded-lg bg-red-50 px-3 py-2 text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                    <button
                      onClick={() => setCalisthenicsSets([...calisthenicsSets, { reps: "10" }])}
                      className="w-full rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm"
                    >
                      Add Set
                    </button>
                  </div>
                )}

                <button
                  onClick={addExercise}
                  className="btn-primary mt-4 w-full"
                >
                  {editingIndex !== null ? "Update exercise" : "Add exercise"}
                </button>
              </div>
            )}
          </div>
    </FullScreenSheet>
  );
}