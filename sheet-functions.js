// 공성전 관련 함수들
function addSiegeMember(sheetId) {
    const name = prompt('멤버 이름:');
    if(!name) return;
    
    const sheet = allSheets.find(s => s.id === sheetId);
    
    // 회차 구조 확인
    if(sheet.rounds) {
        const history = {};
        sheet.rounds.forEach(round => {
            history[round.id] = { scores: [0,0,0,0,0,0,0] };
        });
        sheet.data.push({
            name: name,
            history: history
        });
    } else {
        sheet.data.push({
            name: name,
            scores: [0,0,0,0,0,0,0]
        });
    }
    save();
}

function updateSiegeScore(sheetId, memberIdx, dayIdx, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    
    // 회차 구조 확인
    if(sheet.rounds) {
        const currentRound = sheet.currentRound || 1;
        if(!sheet.data[memberIdx].history) sheet.data[memberIdx].history = {};
        if(!sheet.data[memberIdx].history[currentRound]) {
            sheet.data[memberIdx].history[currentRound] = { scores: [0,0,0,0,0,0,0] };
        }
        sheet.data[memberIdx].history[currentRound].scores[dayIdx] = Number(value) || 0;
    } else {
        sheet.data[memberIdx].scores[dayIdx] = Number(value) || 0;
    }
    save();
}

function deleteSiegeMember(sheetId, memberIdx) {
    const sheet = allSheets.find(s => s.id === sheetId);
    sheet.data.splice(memberIdx, 1);
    save();
}

function updateSiegeCutoff(sheetId, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    sheet.cutoff = Number(value) || 0;
    save();
}

// 길드전 관련 함수들
function addGuildWarMember(sheetId) {
    const name = prompt('멤버 이름:');
    if(!name) return;
    
    const sheet = allSheets.find(s => s.id === sheetId);
    
    // 회차 구조 확인
    if(sheet.rounds) {
        const history = {};
        sheet.rounds.forEach(round => {
            history[round.id] = { outer: 0, inner: 0, main: 0 };
        });
        sheet.data.push({
            name: name,
            history: history
        });
    } else {
        sheet.data.push({
            name: name,
            outer: 0,
            inner: 0,
            main: 0
        });
    }
    save();
}

function updateGuildWar(sheetId, memberIdx, field, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    
    // 회차 구조 확인
    if(sheet.rounds) {
        const currentRound = sheet.currentRound || 1;
        if(!sheet.data[memberIdx].history) sheet.data[memberIdx].history = {};
        if(!sheet.data[memberIdx].history[currentRound]) {
            sheet.data[memberIdx].history[currentRound] = { outer: 0, inner: 0, main: 0 };
        }
        sheet.data[memberIdx].history[currentRound][field] = Number(value) || 0;
    } else {
        sheet.data[memberIdx][field] = Number(value) || 0;
    }
    save();
}

function updateGuildWarTotal(sheetId, memberIdx, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    const totalScore = Number(value) || 0;
    const weights = sheet.weights || { outer: 20, inner: 35, main: 50 };
    const maxBattles = 5;
    
    let outerVal = 0;
    let innerVal = 0;
    let mainVal = 0;
    
    const findClosestGuildwarCounts = () => {
        if(totalScore === 0) return { outer: 0, inner: 0, main: 0 };
        let best = null;
        let bestDiff = Infinity;
        for(let outer = 0; outer <= maxBattles; outer++) {
            for(let inner = 0; inner <= maxBattles; inner++) {
                for(let main = 0; main <= maxBattles; main++) {
                    const totalWins = outer + inner + main;
                    if(totalWins > maxBattles) continue;
                    const total = outer * weights.outer + inner * weights.inner + main * weights.main;
                    const diff = Math.abs(totalScore - total);
                    if(diff < bestDiff) {
                        bestDiff = diff;
                        best = { outer, inner, main, totalWins, diff };
                    } else if(diff === bestDiff && best) {
                        if(totalWins > best.totalWins) {
                            best = { outer, inner, main, totalWins, diff };
                        } else if(totalWins === best.totalWins) {
                            if(main > best.main || (main === best.main && inner > best.inner)) {
                                best = { outer, inner, main, totalWins, diff };
                            }
                        }
                    }
                }
            }
        }
        return best;
    };
    
    const combo = typeof deriveGuildwarCounts === 'function'
        ? deriveGuildwarCounts(totalScore, weights, maxBattles)
        : null;
    
    if(combo) {
        outerVal = combo.outer;
        innerVal = combo.inner;
        mainVal = combo.main;
    } else {
        const closest = findClosestGuildwarCounts();
        if(closest) {
            outerVal = closest.outer;
            innerVal = closest.inner;
            mainVal = closest.main;
        } else {
            const sumSquares = weights.outer * weights.outer + weights.inner * weights.inner + weights.main * weights.main;
            const factor = sumSquares === 0 ? 0 : (totalScore / sumSquares);
            outerVal = Number((factor * weights.outer).toFixed(2));
            innerVal = Number((factor * weights.inner).toFixed(2));
            mainVal = Number((factor * weights.main).toFixed(2));
        }
    }
    
    if(sheet.rounds) {
        const currentRound = sheet.currentRound || 1;
        if(!sheet.data[memberIdx].history) sheet.data[memberIdx].history = {};
        if(!sheet.data[memberIdx].history[currentRound]) {
            sheet.data[memberIdx].history[currentRound] = { outer: 0, inner: 0, main: 0 };
        }
        sheet.data[memberIdx].history[currentRound].outer = outerVal;
        sheet.data[memberIdx].history[currentRound].inner = innerVal;
        sheet.data[memberIdx].history[currentRound].main = mainVal;
    } else {
        sheet.data[memberIdx].outer = outerVal;
        sheet.data[memberIdx].inner = innerVal;
        sheet.data[memberIdx].main = mainVal;
    }
    
    save();
}

function deleteGuildWarMember(sheetId, memberIdx) {
    const sheet = allSheets.find(s => s.id === sheetId);
    sheet.data.splice(memberIdx, 1);
    save();
}

function calculateGuildWarTotal(sheet) {
    // 회차 구조 확인
    if(sheet.rounds) {
        const currentRound = sheet.currentRound || 1;
        const weights = sheet.weights || { outer: 20, inner: 35, main: 50 };
        return sheet.data.reduce((sum, member) => {
            const roundData = member.history?.[currentRound] || { outer: 0, inner: 0, main: 0 };
            return sum + (roundData.outer * weights.outer + roundData.inner * weights.inner + roundData.main * weights.main);
        }, 0);
    }
    return sheet.data.reduce((sum, member) => {
        return sum + (member.outer * 20 + member.inner * 35 + member.main * 50);
    }, 0);
}

// 총력전 관련 함수들
function addTotalWarMember(sheetId) {
    const name = prompt('멤버 이름:');
    if(!name) return;
    
    const sheet = allSheets.find(s => s.id === sheetId);
    
    // 회차 구조 확인
    if(sheet.rounds) {
        const history = {};
        sheet.rounds.forEach(round => {
            history[round.id] = { rank: 100 };
        });
        sheet.data.push({
            name: name,
            history: history
        });
    } else {
        sheet.data.push({
            name: name,
            rank: 100
        });
    }
    save();
}

function updateTotalWar(sheetId, memberIdx, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    
    // 회차 구조 확인
    if(sheet.rounds) {
        const currentRound = sheet.currentRound || 1;
        if(!sheet.data[memberIdx].history) sheet.data[memberIdx].history = {};
        if(!sheet.data[memberIdx].history[currentRound]) {
            sheet.data[memberIdx].history[currentRound] = { rank: 100 };
        }
        sheet.data[memberIdx].history[currentRound].rank = Number(value) || 100;
    } else {
        sheet.data[memberIdx].rank = Number(value) || 100;
    }
    save();
}

function deleteTotalWarMember(sheetId, memberIdx) {
    const sheet = allSheets.find(s => s.id === sheetId);
    sheet.data.splice(memberIdx, 1);
    save();
}

function calculateTotalWarAverage(sheet) {
    if(sheet.data.length === 0) return 0;
    
    // 회차 구조 확인
    if(sheet.rounds) {
        const currentRound = sheet.currentRound || 1;
        const total = sheet.data.reduce((sum, member) => {
            const roundData = member.history?.[currentRound] || { rank: 100 };
            return sum + roundData.rank;
        }, 0);
        return (total / sheet.data.length).toFixed(2);
    }
    
    const total = sheet.data.reduce((sum, member) => sum + member.rank, 0);
    return total / sheet.data.length;
}

// 강림 원정대 관련 함수들
function updateExpeditionTotal(sheetId, memberIdx, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    
    if(sheet.rounds) {
        const currentRound = sheet.currentRound || 1;
        if(!sheet.data[memberIdx].history) sheet.data[memberIdx].history = {};
        if(!sheet.data[memberIdx].history[currentRound]) {
            sheet.data[memberIdx].history[currentRound] = { total: 0 };
        }
        sheet.data[memberIdx].history[currentRound].total = Number(value) || 0;
    } else {
        sheet.data[memberIdx].total = Number(value) || 0;
    }
    save();
}

function updateExpeditionCutoff(sheetId, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    sheet.cutoff = Number(value) || 0;
    save();
}

// 랭킹 관련 함수들
function addRankingMember(sheetId) {
    const name = prompt('멤버 이름:');
    if(!name) return;
    
    const sheet = allSheets.find(s => s.id === sheetId);
    sheet.data.push({
        name: name,
        siege: 0,
        guildwar: 0,
        totalwar: 0,
        score: 0
    });
    save();
}

function updateRankingScore(sheetId, memberName, field, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    const member = sheet.data.find(m => m.name === memberName);
    member[field] = Number(value) || 0;
    member.score = (member.siege + member.guildwar + member.totalwar) / 3;
    save();
}

function deleteRankingMember(sheetId, memberName) {
    const sheet = allSheets.find(s => s.id === sheetId);
    sheet.data = sheet.data.filter(m => m.name !== memberName);
    save();
}

// 시트 길드 이름 업데이트
function updateSheetGuildName(sheetId, value) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) return;
    sheet.guildName = value;
    save();
}
