var japaneseCustomEditor = (() => {
	var jce = {};
	var isEmpty = false;

	// オプションの既定値
	var defaultOptions = {
		activeCellBackColor: '#CCC6',
		editFontColor: '#444',
		editorTextAlign: 'center',	// start, center, end
		editorVerticalAlign: 'center',	// start, center, end
		pressSpaceToEdit: false,
		hideSelection: true
	};

	// 列定義で使用するカスタムエディタ
	jce.editor = {};

	jce.plugin = (optVal = {}) => {
		// エディタとしてdivを作成
		var editor = document.createElement('div');
		editor.setAttribute('id', 'editor');
		editor.setAttribute('contenteditable', true);
		editor.style.position = 'absolute';
		editor.style.outline = 'none';
		editor.style.display = 'none';

		var options = {...defaultOptions, ...optVal};

		// エディタを表示しているワークシート
		var sheet = null;
		// 最後に選択していたセル（hideSelectionがfalseのとき選択を戻すために使う）
		var lastSelectedCell = null;
		// trueの間はresetSelectionで選択を消さない
		var keepSelection = false;
		// 編集を始めたときの値と、そのときのエディタの中身
		var opened = null;

		// このプラグインのエディタで編集中かどうか
		function isEditing() {
			return !!(sheet && sheet.edition && sheet.options.columns[sheet.edition[2]]?.type === customeditor);
		}

		// 編集を終えて値を保存する
		function saveEditor() {
			if (isEditing()) {
				sheet.closeEditor(sheet.edition[0], true);
			}
		}

		// エディタに入力されている文字列を取得する
		function getEditorText() {
			// 空白は表示のために&nbsp;に変えているので元に戻す
			// ブラウザやopenEditorで追加したdivにより末尾に余計な改行が付くことがあるので削除する
			return editor.innerText.replaceAll('\u00a0', ' ').replace(/\n+$/, '');
		}

		// エディタの末尾にキャレットを移動する
		function moveCaretToEnd() {
			const last = editor.lastChild;
			if (last && last.nodeType === Node.TEXT_NODE) {
				document.getSelection()?.setPosition(last, last.length);
			} else {
				document.getSelection()?.setPosition(editor, editor.childNodes.length);
			}
		}

		// エディタにフォーカスを当てる。ほかの表や表の外を操作しているときは何もしない
		function focusEditor() {
			if (sheet && jexcel.current === sheet) {
				editor.focus();
			}
		}

		// 実際のカスタムエディタを定義
		var customeditor = {
			closeEditor : function(cell, save) {
				let value = cell.innerText;
				if (save) {
					// 何も変更していない場合は元の値をそのまま返す
					value = opened && opened.html === editor.innerHTML ? opened.value : getEditorText();
				}
				opened = null;
				cell.style.color = '';
				cell.style.caretColor = 'transparent';
				editor.innerText = '';
				editor.style.caretColor = 'transparent';
				return value;
			},
			openEditor : function(cell, text, x, y, obj, column) {
				sheet = obj;
				if (cell == editor) {
					// touchイベントではeditorが渡されるのでcellに変換する
					let x = editor.getAttribute('data-x');
					let y = editor.getAttribute('data-y');
					cell = jexcel.current.getCellFromCoords(x, y);
				}
				cell.classList.add('editor');
				let div = document.createElement('div');
				// カスタムエディタではcellに何らかの子要素を追加する必要があるのでとりあえずdivを追加
				cell.appendChild(div);
				cell.style.color = 'transparent';
				if (!isEmpty) {
					editor.innerText = text ?? '';
					editor.innerHTML = editor.innerHTML.replaceAll(' ', '&nbsp;');
					if (editor.innerText.length > 0) {
						if (event !== undefined) {
							// タッチ操作以外で何か入力されている場合はその末尾にキャレットを表示する
							event.preventDefault();
							moveCaretToEnd();
						}
					} else {
						// 空のセルの場合、vertical-align:centerを実現するためにdivを追加する
						const style = `width:1px;outline:none;caret-color:black;${({
											'start': 'margin-right:auto',
											'center': 'margin-right:auto;margin-left:auto',
											'end': 'margin-left:auto',
										})[options.editorTextAlign]};${({
											'start': 'margin-bottom:auto',
											'center': 'margin-top:auto;margin-bottom:auto',
											'end': 'margin-top:auto',
										})[options.editorVerticalAlign]};`;
						editor.innerHTML = `<div style="${style}">_</div>`;
						let height = editor.children[0].clientHeight;
						editor.innerHTML = `<div contenteditable="true" style="${style}height:${height}px;"></div>`;
					}
					opened = { value: text, html: editor.innerHTML };
				} else {
					opened = null;
					isEmpty = false;
				}
				if (event == undefined) {
					// タッチ操作の場合、選択を解除
					document.getSelection().collapse(editor);
				}
				editor.style.caretColor = 'black';
				editor.style.textAlign = options.editorTextAlign;
				editor.style.alignContent = options.editorVerticalAlign;
				editor.focus();
			},
			getValue : function(cell) {
				return cell.innerText;
			},
			updateCell : function(div, value, force) {
				div.innerText = value;
				div.innerHTML = div.innerHTML.replaceAll(' ', '&nbsp;');
				return value;
			}
		};

		editor.addEventListener('keydown', (e) => {
			let x = editor.getAttribute('data-x');
			let y = editor.getAttribute('data-y');
			if (!jexcel.current || x == undefined || y == undefined) return;
			if (e.which == 27) {
				// Escape
			} else if (e.which == 13 || e.which == 9) {
				// Enter
				if (jexcel.current.edition) {
					editor.blur();
				} else if (getEditorText() != '') {
					jexcel.current.setValue(jexcel.current.highlighted, getEditorText());
				}
				e.preventDefault();
			}

			// Which key
			if (e.which == 13 || e.which == 9) {
				// Move cursor, Tab
				jexcel.current.updateSelectionFromCoords(x, y, x, y);
			} if (e.which == 33 || e.which == 34) {
				// PageUp, PageDown
				x = parseInt(x);
				y = parseInt(y);
				// 画面に見えている表の高さの分だけ移動する
				const h1 = Math.min(jexcel.current.content.getBoundingClientRect().height, window.innerHeight);
				const heightOf = (row) => jexcel.current.records[row][x].element.getBoundingClientRect().height;
				let h2 = heightOf(y);
				if (e.which == 33) {
					// Up
					while (y > 0 && h2 < (h1 - 30)) {
						y--;
						h2 += heightOf(y);
					}
				} else {
					// Down
					while (y < jexcel.current.rows.length - 1 && h2 < (h1 - 30)) {
						y++;
						h2 += heightOf(y);
					}
				}
				jexcel.current.updateSelectionFromCoords(x, y, x, y);
				scrollToCell(jexcel.current, x, y);
				e.preventDefault();
				return;
			} else if (e.which == 8) {
				// Backspace
				if (!jexcel.current.edition) {
					jexcel.current.setValue(jexcel.current.highlighted, '');
					e.stopImmediatePropagation();
				} else if (editor.innerText == '' || editor.innerText == '\n') {
					e.preventDefault();
				}
			} else {
				if ((e.ctrlKey || e.metaKey) && ! e.shiftKey) {
					if (e.which == 67 || e.which == 88) {
						// Ctrl + C, Ctrl + X
					} else if (e.which == 86) {
						// Ctrl + V
					}
				} else {
					if (e.keyCode == 113) {
						// F2
						if (!jexcel.current.edition) {
							jexcel.current.openEditor(jexcel.current.records[y][x].element, false);
						}
					} else if (e.keyCode == 32) {
						// space
						if (!jexcel.current.edition) {
							// 既定ではspace押下で編集モードになるだけでspaceが入力されないためプログラムで設定する
							jexcel.current.openEditor(jexcel.current.records[y][x].element, false);
							if (options.pressSpaceToEdit) {
								const style = `width:1px;outline:none;caret-color:black;${({
													'start': 'margin-right:auto',
													'center': 'margin-right:auto;margin-left:auto',
													'end': 'margin-left:auto',
												})[options.editorTextAlign]};${({
													'start': 'margin-bottom:auto',
													'center': 'margin-top:auto;margin-bottom:auto',
													'end': 'margin-top:auto',
												})[options.editorVerticalAlign]};`;
								editor.innerHTML = `<div style="${style}">_</div>`;
								let height = editor.children[0].clientHeight;
								editor.innerHTML = `<div contenteditable="true" style="${style}height:${height}px;"></div>`;
							} else {
								editor.innerHTML = '&nbsp;';
								let selection = document.getSelection();
								selection?.setPosition(editor.childNodes[0], 1);
							}
							e.preventDefault();
						} else if (editor.innerHTML.includes('<div ')) {
							// 空のセルのvertical-align:centerを実現するために追加したdivを削除する
							const indexOfBr = editor.innerHTML.indexOf('<div ');
							editor.innerHTML = editor.innerHTML.substring(0, indexOfBr).replace(' ', '&nbsp;');
						}
					} else if ((e.keyCode == 8) ||
							(e.keyCode >= 48 && e.keyCode <= 57) ||
							(e.keyCode >= 96 && e.keyCode <= 111) ||
							(e.keyCode >= 186) ||
							((String.fromCharCode(e.keyCode) == e.key || String.fromCharCode(e.keyCode).toLowerCase() == e.key.toLowerCase()))) {
						if (!jexcel.current.edition) {
							isEmpty = true;
							jexcel.current.openEditor(jexcel.current.records[y][x].element, true);
						}
						if (editor.innerHTML.includes('<div ')) {
							// 空のセルのvertical-align:centerを実現するために追加したdivを削除する
							const indexOfBr = editor.innerHTML.indexOf('<div ');
							editor.innerHTML = editor.innerHTML.substring(0, indexOfBr).replace(' ', '&nbsp;');
						}
					}
				}
			}
		});

		editor.addEventListener('dblclick', (e) => {
			if (!jexcel.current || jexcel.current.edition) return;
			let x = editor.getAttribute('data-x');
			let y = editor.getAttribute('data-y');
			jexcel.current.openEditor(jexcel.current.records[y][x].element, false);
		});
		editor.addEventListener('blur', (e) => {
			saveEditor();
		});
		function editorTouchEnd(e) {
			if (jexcel.tmpElement == editor) {
				// editorをタッチした場合はtmpElementをcellに変更する必要がある
				let x = editor.getAttribute('data-x');
				let y = editor.getAttribute('data-y');
				let cell = jexcel.current.getCellFromCoords(x, y);
				jexcel.tmpElement = cell;
			}
		}
		editor.addEventListener('touchend', editorTouchEnd);
		editor.addEventListener('touchcancel', editorTouchEnd);

		// 表の外やほかの表を操作し始めたときの処理
		function onLeave(e) {
			if (!editor.isConnected) {
				// 表が破棄されている場合は監視をやめる
				watchLeave(false);
				return;
			}
			const container = e.target.closest?.('.jss_container');
			if (container && container.jssWorksheet === sheet) return;
			if (e.type == 'touchstart') {
				// タッチ操作の場合、Jspreadsheetは編集中の値を保存せずに選択を解除するのでその前に保存する
				editor.blur();
				saveEditor();
			}
			if (!options.hideSelection) {
				keepSelection = true;
				setTimeout(() => {
					keepSelection = false;
				}, 0);
			}
		}

		// 表の外の操作を監視する、または監視をやめる
		function watchLeave(on) {
			const method = on ? 'addEventListener' : 'removeEventListener';
			document[method]('touchstart', onLeave, { capture: true, passive: true });
			document[method]('mousedown', onLeave, true);
		}

		function updateEditorPosition() {
			let x = editor.getAttribute('data-x');
			let y = editor.getAttribute('data-y');
			if (!sheet || !x || !y || editor.style.display == 'none') return;
			let cell = sheet.records[y]?.[x]?.element;
			if (!cell) return;
			let cornerCell = sheet.headerContainer.children[0].getBoundingClientRect();
			let contentRect = sheet.content.getBoundingClientRect();
			let info = cell.getBoundingClientRect();
			editor.style.minWidth = (info.width) + 'px';
			editor.style.minHeight = (info.height) + 'px';
			const scrollTop = sheet.content.scrollTop;
			const scrollLeft = sheet.content.scrollLeft;
			editor.style.top = (info.top - contentRect.top + scrollTop) + 'px';
			if (cornerCell.left >= 0) {
				editor.style.left = (info.left - cornerCell.left + 1) + 'px';
			} else {
				editor.style.left = (info.left + scrollLeft - contentRect.left) + 'px';
			}
		}

		function onResizing(e) {
			if (sheet && jexcel.current === sheet && sheet.resizing) {
				updateEditorPosition();
				focusEditor();
			}
		}

		// セルが見えるところまでスクロールする
		function scrollToCell(worksheet, x, y) {
			const cell = worksheet.records[y][x].element;
			cell.scrollIntoView({ block: 'nearest', inline: 'nearest' });
			// 固定表示の見出しに隠れている場合は、その分だけ戻す
			const hidden = worksheet.headerContainer.getBoundingClientRect().bottom - cell.getBoundingClientRect().top;
			if (y > 0 && hidden > 0) {
				worksheet.content.scrollTop -= hidden;
			}
		}

		// 選択されたセルの上にエディタを移動する
		function moveEditor(worksheet, x, y) {
			sheet = worksheet;
			if (typeof worksheet.options.columns[x]?.type != "object" || worksheet.isReadOnly(x, y)) {
				// カスタムエディタのセルではなければeditorは表示しない
				editor.style.display = 'none';
				return;
			}
			watchLeave(true);
			editor.setAttribute('data-x', x);
			editor.setAttribute('data-y', y);
			editor.style.display = 'block';
			updateEditorPosition();
			focusEditor();
			editor.innerHTML = '';
			editor.style.background = options.activeCellBackColor;
			editor.style.color = options.editFontColor;
			editor.style.caretColor = 'transparent';
			if (jexcel.current !== worksheet) return;
			document.getSelection().collapse(editor);
			setTimeout(focusEditor, 1);
		}

		// 選択中のセルにエディタを合わせる（undo、redoではonselectionが発生しないため）
		function syncEditor(worksheet) {
			// 表の外のボタンなどからundo、redoしたときは、エディタを表示したままの場合だけ合わせる
			if (jexcel.current !== worksheet && (options.hideSelection || !worksheet.selectedCell)) return;
			// 選択していた行や列がundo、redoでなくなると選択も消えるので、エディタのあった場所を使う
			const selected = worksheet.selectedCell;
			const x = selected ? Math.min(selected[0], selected[2]) : parseInt(editor.getAttribute('data-x'));
			const y = selected ? Math.min(selected[1], selected[3]) : parseInt(editor.getAttribute('data-y'));
			const maxX = worksheet.cols.length - 1;
			const maxY = worksheet.rows.length - 1;
			if (isNaN(x) || isNaN(y) || maxX < 0 || maxY < 0) return;
			if (!selected || x > maxX || y > maxY) {
				// 有効なセルを再選択する
				worksheet.updateSelectionFromCoords(Math.min(x, maxX), Math.min(y, maxY));
			} else {
				lastSelectedCell = selected;
				moveEditor(worksheet, x, y);
			}
		}

		return function() {
			let plugin = {};

			plugin.init = function(worksheet) {
				if (typeof jexcel === 'undefined') jexcel = jspreadsheet;

				worksheet.content.addEventListener("scroll", (e) => {
					if (worksheet !== sheet) return;
					updateEditorPosition();
					if (editor.style.display != 'none') {
						focusEditor();
					}
				});
				// 行・列のリサイズ時にエディタの位置を更新
				worksheet.content.addEventListener("mousemove", onResizing);
				worksheet.content.addEventListener("touchmove", onResizing);
				// エディタをspreadsheetの一部として追加
				worksheet.content.appendChild(editor);
				// カスタムエディタを中身のあるものに入れ替える
				worksheet.options.columns.forEach(c => {
					if (c.type == jce.editor) {
						c.type = customeditor;
					}
				})
				// resetSelectionメソッドにオプション(hideSelection)のロジックを追加
				const defaultResetSelect = worksheet.resetSelection;
				worksheet.resetSelection = function() {
					if (keepSelection && worksheet === sheet) return 0;
					const result = defaultResetSelect();
					if (options.hideSelection) {
						editor.style.display = 'none';
					}
					return result;
				}
			}

			plugin.onevent = function(event, a, b, c, d) {
				switch (event) {
					case 'onbeforeselection':
						if (!editor.parentNode.parentNode.classList.contains('jtabs-selected')) {
							// editorをアクティブシートに移動
							a.content.appendChild(editor);
						}
						return true;
					case 'onselection':
						// 以前に選択していたセルの後処理
						saveEditor();
						lastSelectedCell = a.selectedCell;
						moveEditor(a, b, c);
						break;
					case 'onblur':
						if (options.hideSelection) {
							editor.style.display = 'none';
						} else if (lastSelectedCell) {
							// 選択を元に戻す。利用者のイベントは発生させない
							const ignoreEvents = a.parent.ignoreEvents;
							a.parent.ignoreEvents = true;
							a.updateSelectionFromCoords(...lastSelectedCell);
							a.parent.ignoreEvents = ignoreEvents;
						}
						break;
					case 'onafterchanges':
						// 履歴に残した選択範囲は、矢印キーで移動すると一緒に変わってしまうので複製しておく
						const history = a.history[a.historyIndex];
						if (history && history.selection) {
							history.selection = [...history.selection];
						}
						break;
					case 'oncopy':
						// htmlのescape文字を通常の文字に変換する
						let div = document.createElement('div');
						c = c.split(/\r\n|\r|\n/).map(c => {
							div.innerHTML = c;
							return div.innerText;
						}).join('\n');
						// コピーしたセルが空の場合、空文字をクリップボードにコピーする
						if (c.length === 0 || c.charCodeAt(c.length-1) == 10) {
							c += "\n\n";
						}
						return c;
					case 'onbeforepaste':
						// 空白セルを含むコピー＆ペーストにバグがあるので対策する
						if (b.length == 0) {
							return [['']];
						} else {
							for (let i = 0; i < b.length; i++) {
								for (let j = 0; j < b[i].length; j++) {
									b[i][j] = b[i][j].value;
								}
							}
							return b;
						}
					case 'onresizecolumn':
					case 'onresizerow':
						updateEditorPosition();
						focusEditor();
						break;
					case 'onundo':
					case 'onredo':
						syncEditor(a);
						break;
				}
			}

			plugin.persistence = function(worksheet, method, args) {
			}

			plugin.contextMenu = function(instance, x, y, e, items) {
				return items;
			}

			plugin.toolbar = function(instance, items) {
				return items;
			}

			return plugin;
		};
	}

	return jce;
})();
