(function(W){
  'use strict';
  var R=W.ArenaRules.reversi,corners=[0,7,56,63],danger={9:0,14:7,49:56,54:63};
  function evaluate(s,side){
    if(s.over)return s.winner===s.players[side]?100000:s.winner?-100000:0;
    var score=0,filled=s.counts[0]+s.counts[1];
    s.board.forEach(function(stone,i){if(stone===-1)return;var weight=corners.indexOf(i)>=0?160:(i%8===0||i%8===7||i<8||i>=56)?8:1;if(danger[i]!==undefined&&s.board[danger[i]]===-1)weight=-45;score+=(stone===side?1:-1)*weight;});
    score+=8*(R.moves(s.board,side).length-R.moves(s.board,1-side).length);
    if(filled>48)score+=5*(s.counts[side]-s.counts[1-side]);
    return score;
  }
  function getAIMove(s,uid){
    if(s.turn!==uid||s.over)return null;
    var side=s.players.indexOf(uid),best=null,bestValue=-Infinity;
    R.validMoves(s).forEach(function(cell){var next=R.applyAction(s,uid,cell),value=evaluate(next,side);
      if(!next.over&&next.turn!==uid){var worst=Infinity;R.validMoves(next).forEach(function(reply){worst=Math.min(worst,evaluate(R.applyAction(next,next.turn,reply),side));});value=worst;}
      if(value>bestValue){bestValue=value;best=cell;}
    });return best;
  }
  function renderGame(container,onMove){
    var summary=document.createElement('p'),grid=document.createElement('div'),hint=document.createElement('p'),buttons=[],state;
    summary.className='za-reversi-score';summary.setAttribute('aria-live','polite');grid.className='za-board za-reversi-board';grid.setAttribute('role','group');grid.setAttribute('aria-label','8 × 8 黑白棋棋盤');hint.className='za-practice-note';
    for(var i=0;i<64;i++){var button=document.createElement('button');button.type='button';button.dataset.cell=i;button.tabIndex=i===19?0:-1;grid.appendChild(button);buttons.push(button);}
    container.appendChild(summary);container.appendChild(grid);container.appendChild(hint);
    function click(e){var b=e.target.closest('[data-cell]');if(b&&state&&R.validateAction(state,'human',+b.dataset.cell))onMove(+b.dataset.cell);}
    function keydown(e){var b=e.target.closest('[data-cell]');if(!b)return;var d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(!d)return;e.preventDefault();var n=+b.dataset.cell,x=n%8+d[0],y=Math.floor(n/8)+d[1];if(x<0||x>=8||y<0||y>=8)return;buttons.forEach(function(b){b.tabIndex=-1;});buttons[y*8+x].tabIndex=0;buttons[y*8+x].focus();}
    grid.addEventListener('click',click);grid.addEventListener('keydown',keydown);
    return {update:function(s){state=s;var legal=R.validMoves(s);summary.textContent='你（黑） '+s.counts[0]+'　：　'+s.counts[1]+' 電腦（白）';
      hint.textContent=s.over?'雙方都無法落子，棋子較多的一方獲勝。':s.passed?(s.passed==='human'?'你暫時無棋可下，由電腦繼續。':'電腦暫時無棋可下，請繼續落子。'):'有圓點的格子可以落子；夾住對方棋子即可翻轉。';
      buttons.forEach(function(b,i){var stone=s.board[i],can=s.turn==='human'&&legal.indexOf(i)>=0;b.className=(stone===0?'rv-black':stone===1?'rv-white':can?'rv-legal':'')+(s.last===i?' last':'');b.setAttribute('aria-disabled',String(!can));b.setAttribute('aria-label','第 '+(Math.floor(i/8)+1)+' 列，第 '+(i%8+1)+' 行：'+(stone===0?'黑棋':stone===1?'白棋':can?'可落子':'空位'));});},destroy:function(){grid.removeEventListener('click',click);grid.removeEventListener('keydown',keydown);summary.remove();grid.remove();hint.remove();state=null;}};
  }
  W.AstraArena.register(Object.assign({},R,{renderGame:renderGame,getAIMove:getAIMove}));
})(window);
