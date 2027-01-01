import {
  evaluateNavigationStep,
  calculateBearing,
  haversineDistance,
  NavigationState,
  NavigationStepResult,
  TurnCue,
} from '@rute-unik/shared';
import { AudioGuideService } from './audioService';

export class MobileRunnerEngine {
  private routeCoords: [number, number][];
  private turnCues: TurnCue[];
  private audioService: AudioGuideService;
  private state: NavigationState;
  private language: 'id' | 'en' = 'id';
  private breadcrumbSegments: [number, number][][] = [[]];

  constructor(
    routeCoords: [number, number][],
    turnCues: TurnCue[],
    audioService: AudioGuideService,
    language: 'id' | 'en' = 'id'
  ) {
    this.routeCoords = routeCoords;
    this.turnCues = turnCues;
    this.audioService = audioService;
    this.language = language;
    this.state = {
      offRouteConsecutiveTicks: 0,
      wasOffRoute: false,
      isCompleted: false,
    };
  }

  /**
   * Starts a new breadcrumb segment (e.g. after resuming from pause) so
   * paused movement is never connected by a straight line on the map.
   */
  startNewSegment(): void {
    const current =
      this.breadcrumbSegments[this.breadcrumbSegments.length - 1];
    if (current && current.length > 0) {
      this.breadcrumbSegments.push([]);
    }
  }

  /**
   * Called on every GPS location update.
   * Evaluates navigation step and automatically triggers audio cues through AudioGuideService.
   */
  handleLocationTick(
    currentPos: [number, number],
    timestamp?: number,
    headingDegrees?: number | null
  ): NavigationStepResult {
    const currentSegment =
      this.breadcrumbSegments[this.breadcrumbSegments.length - 1];

    // Derive live heading from recent movement if GPS sensor didn't supply a valid heading
    let resolvedHeading: number | null =
      typeof headingDegrees === 'number' &&
      Number.isFinite(headingDegrees) &&
      headingDegrees >= 0
        ? headingDegrees
        : null;

    if (resolvedHeading === null && currentSegment.length > 0) {
      for (let i = currentSegment.length - 1; i >= 0; i--) {
        if (haversineDistance(currentSegment[i], currentPos) >= 4) {
          resolvedHeading = calculateBearing(currentSegment[i], currentPos);
          break;
        }
      }
    }

    currentSegment.push(currentPos);

    const stepResult = evaluateNavigationStep(
      currentPos,
      this.routeCoords,
      this.turnCues,
      this.state,
      {
        nowTimestamp: timestamp,
        runnerHeadingDegrees: resolvedHeading,
      }
    );

    this.state = stepResult.nextState;

    // Speak triggered events through audio service
    for (const event of stepResult.events) {
      const message =
        this.language === 'id' ? event.messageId : event.messageEn;
      const isPriority =
        event.type === 'off_route' || event.type === 'action_turn';
      this.audioService.speak(message, isPriority);
    }

    return stepResult;
  }

  getBreadcrumbs(): [number, number][] {
    return this.breadcrumbSegments.flat();
  }

  getBreadcrumbSegments(): [number, number][][] {
    return this.breadcrumbSegments
      .filter((seg) => seg.length > 0)
      .map((seg) => [...seg]);
  }

  getState(): NavigationState {
    return { ...this.state };
  }

  setLanguage(lang: 'id' | 'en'): void {
    this.language = lang;
    this.audioService.setLanguage(lang === 'id' ? 'id-ID' : 'en-US');
  }
}
