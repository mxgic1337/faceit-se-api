import express from 'express';
import { COMPETITION_ID } from './avg';
import { findUserProfile, getPlayerMatchHistory, getPlayerMatchHistoryV1 } from '../util/faceit';
import { handleError } from '../server';

export const statsRoute = express.Router();

statsRoute.get('/:playerName', (req, res) => {
  findUserProfile(req.params.playerName)
    .then(async (player) => {
      if (!player) {
        res.send(
          `Nie znaleziono gracza ${req.params.playerName}. Wielkość liter w nicku ma znaczenie.`
        );
        return;
      }

      if (!player.playsCS2) {
        res.send(`Ten gracz nigdy nie grał w CS2 na FACEIT.`);
        return;
      }

      let startDate = new Date();
      startDate.setHours(0);
      startDate.setMinutes(0);
      startDate.setSeconds(0);
      let size = 100;

      if (req.query.startDate && !isNaN(Number(req.query.startDate))) {
        startDate = new Date(Number(req.query.startDate));
        size = 500;
      }

      try {
        const { wins, losses, diff } = await calculateMatchStatsV1(player.id, size, startDate)
          .catch(() => {
            console.warn(`Nie udało się pobrać statystyk gracza ${player.username} poprzez API v1. Dla tego zapytania używam API v4.`)
            return calculateMatchStatsV4(player.id, size, startDate)
          });

        let diffString = diff !== undefined ? (diff > 0 ? `+${diff}` : diff) : '?'

        let format =
          (req.query.format as string | undefined) ||
          `LVL: $lvl, ELO: $elo ($diff), Mecze: $winsW / $lossesL`;
        format = format
          .replace('$name', player.username)
          .replace('$lvl', String(player.level))
          .replace('$elo', String(player.elo))
          .replace('$diff', String(diffString))
          .replace('$wins', String(wins))
          .replace('$losses', String(losses));
        res.send(format);
      } catch (err) {
        handleError(err, res);
      }
    })
    .catch((err) => {
      handleError(err, res);
    });
});


function calculateMatchStatsV1(id: string, size: number, startDate: Date) {
  return new Promise<{ wins: number; losses: number; diff: number }>((resolve, reject) => {
    getPlayerMatchHistoryV1(id, size)
      .then((matches) => {
        if (matches.length === 0) {
          return reject(
            'Nie znaleziono meczów z których można wyliczyć statystyki.'
          );
        }

        let wins = 0;
        let losses = 0;
        let diff = 0;

        const todayMatches = matches.filter(
          (match) =>
            startDate.getTime() <= match.created_at &&
            match.competitionId === COMPETITION_ID
        );

        if (todayMatches.length > 0) {
          for (const match of todayMatches) {
            if (match.i2 === match.teamId) {
              wins++;
            } else {
              losses++;
            }

            console.log(match)

            const diffNum = Number(match.elo_delta);
            if (!isNaN(diffNum)) diff += diffNum;
          }
        }

        resolve({ wins, losses, diff });
      })
      .catch((err) => {
        reject(err);
      });
  });
}

function calculateMatchStatsV4(id: string, size: number, startDate: Date) {
  return new Promise<{ wins: number; losses: number, diff: undefined }>((resolve, reject) => {
    getPlayerMatchHistory(id, size)
      .then((matches) => {
        if (matches.length === 0) {
          return reject(
            'Nie znaleziono meczów z których można wyliczyć statystyki.'
          );
        }

        let wins = 0;
        let losses = 0;

        const todayMatches = matches.filter(
          (match) =>
            startDate.getTime() <= match.started_at * 1000 &&
            match.competition_id === COMPETITION_ID
        );

        if (todayMatches.length > 0) {
          for (const match of todayMatches) {
            let teamId;

            if (
              match.teams.faction1.players.find(
                (teamPlayer) => teamPlayer.player_id === id
              )
            ) {
              teamId = 'faction1';
            } else if (
              match.teams.faction2.players.find(
                (teamPlayer) => teamPlayer.player_id === id
              )
            ) {
              teamId = 'faction2';
            }

            if (!teamId) continue;

            if (match.results.winner === teamId) {
              wins++;
            } else {
              losses++;
            }
          }
        }

        resolve({ wins, losses, diff: undefined });
      })
      .catch((err) => {
        reject(err);
      });
  });
}
