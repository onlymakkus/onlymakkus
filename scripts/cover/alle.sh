# alle.sh [final] namen…  rechnet je zwei gleichzeitig und klebt einen Bogen zusammen
f=""; [ "$1" = final ] && { f=final; shift; }
printf '%s\n' "$@" | xargs -P2 -I{} sh -c "KERNE=2 v/bin/python mach.py {} $f 2>&1 | grep -E ' s\$|Error|error:|line' | grep -v CUEW"
[ "$BOGEN" = 0 ] && exit
i=""; n=0; for x in "$@"; do i="$i -i out/$x.png"; n=$((n+1)); done
w=3; [ $n -lt 3 ] && w=$n; l=$(python3 -c "print('|'.join(f'{(k%$w)*640}_{(k//$w)*400}' for k in range($n)))")
[ $n -gt 1 ] && ffmpeg -v error -y $i -filter_complex "$(python3 -c "print(''.join(f'[{k}]scale=640:400[a{k}];' for k in range($n))+''.join(f'[a{k}]' for k in range($n)))")xstack=inputs=$n:layout=$l:fill=black" s.png || cp out/$1.png s.png
