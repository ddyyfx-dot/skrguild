// 시트 프리셋 시스템
// 시트를 코드로 변환하여 공유하고, 코드로 시트를 복원하는 기능

// 시트 → 프리셋 코드 변환
function exportSheetToPreset(sheetId) {
    const sheet = allSheets.find(s => s.id === sheetId);
    if(!sheet) {
        alert('시트를 찾을 수 없습니다.');
        return;
    }
    
    // 데이터 제거 (구조만 공유)
    const presetData = {
        version: '1.0',
        name: sheet.name,
        type: sheet.type,
        guildName: sheet.guildName || '',
        createdAt: new Date().toISOString()
    };
    
    // 시트 타입별 구조 정보 추가
    if(sheet.type === 'siege') {
        presetData.cutoff = sheet.cutoff || 0;
    } else if(sheet.type === 'expedition') {
        presetData.cutoff = sheet.cutoff || 0;
        presetData.divisor = sheet.divisor || 3;
    } else if(sheet.type === 'guildwar') {
        presetData.weights = sheet.weights || { outer: 20, inner: 35, main: 50 };
    } else if(sheet.type === 'general') {
        presetData.columns = sheet.columns;
        presetData.columnTypes = sheet.columnTypes;
        presetData.buttonOptions = sheet.buttonOptions || {};
        presetData.useGuildMembers = sheet.useGuildMembers || false;
        presetData.scoreContribution = sheet.scoreContribution || { columns: {} };
        presetData.calculation = sheet.calculation || { type: 'none' };
    }
    
    // JSON → Base64 인코딩
    const jsonString = JSON.stringify(presetData);
    const base64Code = btoa(unescape(encodeURIComponent(jsonString)));
    
    // 프리셋 코드 생성 (읽기 쉽게 하이픈 추가)
    const presetCode = base64Code.match(/.{1,4}/g).join('-');
    
    // 모달 표시
    showPresetExportModal(sheet.name, presetCode, presetData);
}

// 프리셋 코드 → 시트 복원
function importSheetFromPreset(presetCode) {
    try {
        // 하이픈 제거 후 Base64 디코딩
        const base64Code = presetCode.replace(/-/g, '');
        const jsonString = decodeURIComponent(escape(atob(base64Code)));
        const presetData = JSON.parse(jsonString);
        
        // 버전 체크
        if(presetData.version !== '1.0') {
            alert('지원하지 않는 프리셋 버전입니다.');
            return;
        }
        
        // 새 시트 생성
        const sheetId = `sheet-${Date.now()}`;
        const currentGuild = guilds.find(g => g.id === currentGuildId);
        
        let newSheet = {
            id: sheetId,
            name: presetData.name,
            type: presetData.type,
            guildName: currentGuild.name,
            createdAt: new Date().toISOString()
        };
        
        // 타입별 데이터 복원
        if(presetData.type === 'siege') {
            newSheet.cutoff = presetData.cutoff || 0;
            newSheet.rounds = [{
                id: 1,
                name: '1회차',
                date: new Date().toISOString().split('T')[0],
                note: ''
            }];
            newSheet.currentRound = 1;
            newSheet.data = guildMembers.map(name => ({
                name: name,
                history: {
                    1: { scores: [0,0,0,0,0,0,0] }
                }
            }));
        } else if(presetData.type === 'expedition') {
            newSheet.cutoff = presetData.cutoff || 0;
            newSheet.divisor = presetData.divisor || 3;
            newSheet.rounds = [{
                id: 1,
                name: '1회차',
                date: new Date().toISOString().split('T')[0],
                note: ''
            }];
            newSheet.currentRound = 1;
            newSheet.data = guildMembers.map(name => ({
                name: name,
                history: {
                    1: { total: 0 }
                }
            }));
        } else if(presetData.type === 'guildwar') {
            newSheet.weights = presetData.weights || { outer: 20, inner: 35, main: 50 };
            newSheet.rounds = [{
                id: 1,
                name: '1회차',
                date: new Date().toISOString().split('T')[0],
                note: ''
            }];
            newSheet.currentRound = 1;
            newSheet.data = guildMembers.map(name => ({
                name: name,
                history: {
                    1: { outer: 0, inner: 0, main: 0 }
                }
            }));
        } else if(presetData.type === 'totalwar') {
            newSheet.rounds = [{
                id: 1,
                name: '1회차',
                date: new Date().toISOString().split('T')[0],
                note: ''
            }];
            newSheet.currentRound = 1;
            newSheet.data = guildMembers.map(name => ({
                name: name,
                history: {
                    1: { rank: 100 }
                }
            }));
        } else if(presetData.type === 'ranking') {
            newSheet.data = guildMembers.map(name => ({
                name: name,
                siege: 0,
                guildwar: 0,
                totalwar: 0,
                score: 0
            }));
        } else if(presetData.type === 'general') {
            newSheet.columns = presetData.columns || ['항목', '값'];
            newSheet.columnTypes = presetData.columnTypes || ['text', 'number'];
            newSheet.buttonOptions = presetData.buttonOptions || {};
            newSheet.useGuildMembers = presetData.useGuildMembers || false;
            newSheet.scoreContribution = presetData.scoreContribution || { columns: {} };
            newSheet.calculation = presetData.calculation || { type: 'none' };
            
            // 데이터 초기화
            if(newSheet.useGuildMembers) {
                newSheet.data = guildMembers.map(memberName => {
                    const defaultValues = newSheet.columnTypes.map((type, idx) => {
                        if(idx === 0) return memberName;
                        if(type === 'button') {
                            const colName = newSheet.columns[idx];
                            const options = newSheet.buttonOptions[colName] || ['옵션1', '옵션2'];
                            return options[0];
                        } else if(type === 'checkbox') {
                            return 'false';
                        } else if(type === 'number') {
                            return 0;
                        } else {
                            return '';
                        }
                    });
                    return { values: defaultValues };
                });
            } else {
                newSheet.data = [];
            }
        }
        
        // 시트 추가
        allSheets.push(newSheet);
        save();
        renderSheets();
        
        showSaveMessage(`"${presetData.name}" 시트를 가져왔습니다!`, 'success');
        
        return true;
        
    } catch(error) {
        console.error('[Preset] 프리셋 가져오기 오류:', error);
        alert('잘못된 프리셋 코드입니다.\n코드를 다시 확인해주세요.');
        return false;
    }
}

// 프리셋 내보내기 모달
function showPresetExportModal(sheetName, presetCode, presetData) {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999]';
    modal.onclick = (e) => {
        if(e.target === modal) modal.remove();
    };
    
    modal.innerHTML = `
        <div class="bg-white rounded-3xl p-8 max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto" onclick="event.stopPropagation()">
            <div class="flex items-center justify-between mb-6">
                <h2 class="text-3xl font-black text-purple-600">시트 프리셋 내보내기</h2>
                <button onclick="this.closest('.fixed').remove()" class="text-gray-400 hover:text-gray-600">
                    <i class="ri-close-line text-3xl"></i>
                </button>
            </div>
            
            <div class="mb-6">
                <h3 class="text-xl font-bold mb-2">"${sheetName}"</h3>
                <p class="text-sm text-gray-500">이 시트의 구조를 다른 사람에게 공유할 수 있습니다</p>
            </div>
            
            <div class="bg-purple-50 p-6 rounded-2xl mb-6">
                <div class="flex items-center justify-between mb-3">
                    <label class="text-sm font-bold text-purple-700">프리셋 코드</label>
                    <button onclick="copyPresetCode('${presetCode}')" class="bg-purple-600 text-white px-4 py-2 rounded-lg text-sm font-bold hover:bg-purple-700">
                        <i class="ri-file-copy-line"></i> 복사
                    </button>
                </div>
                <div class="bg-white p-4 rounded-xl border-2 border-purple-200">
                    <code class="text-xs font-mono break-all text-purple-900">${presetCode}</code>
                </div>
            </div>
            
            <div class="bg-blue-50 p-6 rounded-2xl mb-6">
                <h4 class="font-bold text-blue-900 mb-3 flex items-center gap-2">
                    <i class="ri-information-line"></i>
                    프리셋 정보
                </h4>
                <div class="grid grid-cols-2 gap-3 text-sm">
                    <div>
                        <p class="text-gray-500">시트 타입</p>
                        <p class="font-bold">${getSheetTypeName(presetData.type)}</p>
                    </div>
                    <div>
                        <p class="text-gray-500">생성일</p>
                        <p class="font-bold">${new Date(presetData.createdAt).toLocaleDateString('ko-KR')}</p>
                    </div>
                    ${presetData.type === 'general' ? `
                    <div class="col-span-2">
                        <p class="text-gray-500 mb-1">컬럼</p>
                        <p class="font-bold">${presetData.columns.join(', ')}</p>
                    </div>
                    ` : ''}
                </div>
            </div>
            
            <div class="bg-yellow-50 border-2 border-yellow-200 p-4 rounded-2xl">
                <p class="text-sm text-yellow-800">
                    <i class="ri-alert-line"></i>
                    <strong>안내:</strong> 프리셋 코드는 시트의 <strong>구조만</strong> 포함하며, 실제 데이터는 포함되지 않습니다.
                </p>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 프리셋 갤러리 모달
function showPresetGallery() {
    const modal = document.createElement('div');
    modal.className = 'fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[9999]';
    modal.onclick = (e) => {
        if(e.target === modal) modal.remove();
    };
    
    modal.innerHTML = `
        <div class="bg-white rounded-3xl p-8 max-w-4xl w-full mx-4 max-h-[90vh] overflow-y-auto" onclick="event.stopPropagation()">
            <div class="flex items-center justify-between mb-6">
                <h2 class="text-3xl font-black text-purple-600">시트 프리셋</h2>
                <button onclick="this.closest('.fixed').remove()" class="text-gray-400 hover:text-gray-600">
                    <i class="ri-close-line text-3xl"></i>
                </button>
            </div>
            
            <!-- 프리셋 가져오기 -->
            <div class="bg-gradient-to-r from-purple-50 to-blue-50 p-6 rounded-2xl mb-6">
                <h3 class="text-xl font-bold mb-4 flex items-center gap-2">
                    <i class="ri-download-cloud-line text-purple-600"></i>
                    프리셋 가져오기
                </h3>
                <p class="text-sm text-gray-600 mb-4">다른 사용자가 공유한 프리셋 코드를 입력하세요</p>
                <div class="flex gap-2">
                    <input type="text" id="preset-import-code" placeholder="예: YXNk-ZGZh-c2Rm-..." class="flex-1 !bg-white font-mono text-sm">
                    <button onclick="importPresetFromInput()" class="bg-purple-600 text-white px-6 py-3 rounded-xl font-bold hover:bg-purple-700">
                        <i class="ri-download-line"></i> 가져오기
                    </button>
                </div>
            </div>
            
            <!-- 내 시트 내보내기 -->
            <div class="bg-gradient-to-r from-green-50 to-emerald-50 p-6 rounded-2xl mb-6">
                <h3 class="text-xl font-bold mb-4 flex items-center gap-2">
                    <i class="ri-upload-cloud-line text-green-600"></i>
                    내 시트 내보내기
                </h3>
                <p class="text-sm text-gray-600 mb-4">현재 시트를 프리셋 코드로 변환하여 공유하세요</p>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    ${allSheets.length > 0 ? allSheets.map(sheet => `
                        <button onclick="exportSheetToPreset('${sheet.id}'); this.closest('.fixed').remove();" 
                                class="bg-white p-4 rounded-xl border-2 border-gray-200 hover:border-green-500 text-left transition-all">
                            <div class="flex items-center gap-3">
                                <i class="ri-${getSheetIcon(sheet.type)} text-2xl text-green-600"></i>
                                <div class="flex-1">
                                    <p class="font-bold">${sheet.name}</p>
                                    <p class="text-xs text-gray-500">${getSheetTypeName(sheet.type)}</p>
                                </div>
                                <i class="ri-share-line text-green-600"></i>
                            </div>
                        </button>
                    `).join('') : '<p class="text-gray-400 text-center py-8">내보낼 시트가 없습니다</p>'}
                </div>
            </div>
            
            <!-- 인기 프리셋 템플릿 -->
            <div class="bg-gradient-to-r from-blue-50 to-indigo-50 p-6 rounded-2xl">
                <h3 class="text-xl font-bold mb-4 flex items-center gap-2">
                    <i class="ri-star-line text-blue-600"></i>
                    인기 프리셋 템플릿
                </h3>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    ${getPresetTemplates().map(template => `
                        <button onclick="importSheetFromPreset('${template.code}'); this.closest('.fixed').remove();" 
                                class="bg-white p-4 rounded-xl border-2 border-gray-200 hover:border-blue-500 text-left transition-all">
                            <div class="flex items-center gap-3">
                                <i class="ri-${template.icon} text-2xl text-blue-600"></i>
                                <div class="flex-1">
                                    <p class="font-bold">${template.name}</p>
                                    <p class="text-xs text-gray-500">${template.description}</p>
                                </div>
                                <i class="ri-add-circle-line text-blue-600"></i>
                            </div>
                        </button>
                    `).join('')}
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(modal);
}

// 프리셋 코드 복사
function copyPresetCode(code) {
    navigator.clipboard.writeText(code).then(() => {
        showSaveMessage('프리셋 코드가 복사되었습니다!', 'success');
    }).catch(() => {
        alert('복사에 실패했습니다. 코드를 직접 선택하여 복사해주세요.');
    });
}

// 입력창에서 프리셋 가져오기
function importPresetFromInput() {
    const code = document.getElementById('preset-import-code').value.trim();
    if(!code) {
        alert('프리셋 코드를 입력해주세요.');
        return;
    }
    
    if(importSheetFromPreset(code)) {
        document.querySelector('.fixed').remove();
    }
}

// 시트 타입 이름 반환
function getSheetTypeName(type) {
    const names = {
        'siege': '공성전',
        'expedition': '강림 원정대',
        'guildwar': '길드전',
        'guildwar_winrate': '길드전 승률',
        'totalwar': '총력전',
        'ranking': '종합 랭킹',
        'general': '일반 시트'
    };
    return names[type] || type;
}

// 시트 아이콘 반환
function getSheetIcon(type) {
    const icons = {
        'siege': 'castle-line',
        'expedition': 'fire-line',
        'guildwar': 'sword-line',
        'guildwar_winrate': 'percent-line',
        'totalwar': 'trophy-line',
        'ranking': 'medal-line',
        'general': 'table-line'
    };
    return icons[type] || 'file-line';
}

// 인기 프리셋 템플릿
function getPresetTemplates() {
    return [
        {
            name: '출석 체크',
            description: '길드원 출석 관리',
            icon: 'checkbox-circle-line',
            code: btoa(unescape(encodeURIComponent(JSON.stringify({
                version: '1.0',
                name: '출석 체크',
                type: 'general',
                guildName: '',
                columns: ['길드원', '출석'],
                columnTypes: ['text', 'checkbox'],
                buttonOptions: {},
                useGuildMembers: true,
                calculation: { type: 'none' },
                createdAt: new Date().toISOString()
            })))).match(/.{1,4}/g).join('-')
        },
        {
            name: '강림 원정대 파괴신',
            description: '총점/1판 평균 및 커트라인 관리',
            icon: 'fire-line',
            code: btoa(unescape(encodeURIComponent(JSON.stringify({
                version: '1.0',
                name: '강림 원정대 파괴신',
                type: 'expedition',
                guildName: '',
                cutoff: 0,
                divisor: 3,
                createdAt: new Date().toISOString()
            })))).match(/.{1,4}/g).join('-')
        },
        {
            name: '캐릭터 보유 현황',
            description: '특정 캐릭터 보유 여부',
            icon: 'user-star-line',
            code: btoa(unescape(encodeURIComponent(JSON.stringify({
                version: '1.0',
                name: '캐릭터 보유 현황',
                type: 'general',
                guildName: '',
                columns: ['길드원', '캐릭터1', '캐릭터2', '캐릭터3'],
                columnTypes: ['text', 'button', 'button', 'button'],
                buttonOptions: {
                    '캐릭터1': ['보유', '미보유'],
                    '캐릭터2': ['보유', '미보유'],
                    '캐릭터3': ['보유', '미보유']
                },
                useGuildMembers: true,
                calculation: { type: 'none' },
                createdAt: new Date().toISOString()
            })))).match(/.{1,4}/g).join('-')
        },
        {
            name: '주간 활동 점수',
            description: '주간 활동 점수 집계',
            icon: 'calendar-check-line',
            code: btoa(unescape(encodeURIComponent(JSON.stringify({
                version: '1.0',
                name: '주간 활동 점수',
                type: 'general',
                guildName: '',
                columns: ['길드원', '활동1', '활동2', '활동3', '합계'],
                columnTypes: ['text', 'number', 'number', 'number', 'number'],
                buttonOptions: {},
                useGuildMembers: true,
                calculation: { 
                    type: 'sum',
                    targetColumns: [1, 2, 3],
                    resultColumn: '합계'
                },
                createdAt: new Date().toISOString()
            })))).match(/.{1,4}/g).join('-')
        },
        {
            name: '길드 자금 관리',
            description: '수입/지출 관리',
            icon: 'money-dollar-circle-line',
            code: btoa(unescape(encodeURIComponent(JSON.stringify({
                version: '1.0',
                name: '길드 자금 관리',
                type: 'general',
                guildName: '',
                columns: ['항목', '수입', '지출', '차액'],
                columnTypes: ['text', 'number', 'number', 'number'],
                buttonOptions: {},
                useGuildMembers: false,
                calculation: { type: 'none' },
                createdAt: new Date().toISOString()
            })))).match(/.{1,4}/g).join('-')
        }
    ];
}
