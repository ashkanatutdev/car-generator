import { bug } from './bug';
import { mini } from './mini';
import { piccola } from './piccola';
import { muscle } from './muscle';
import { camper } from './camper';
import { cab } from './cab';
import { trail } from './trail';
import { pickup } from './pickup';
import { racer } from './racer';
import { tourer } from './tourer';
import type { CarModel } from '../types';

export const CARS: CarModel[] = [tourer, bug, mini, piccola, muscle, camper, cab, trail, pickup, racer];
