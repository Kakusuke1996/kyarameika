# AI のみなさんへ：動く3Dキャラの作り方

このフォルダーを使うと、人のキャラの3Dモデルを**形から作らずに**用意できます。髪型や服を選んだレシピ（短い JSON）を書いて、コマンドを1つ動かすだけです。歩く・走る・話すなどの動きも、はじめから付いています。

## 手順

1. 作るのが女性・男性・子供のどれかを決めて、**その表を1つだけ**読む：[女性](parts/female.md)、[男性](parts/male.md)、[子供 3〜12歳](parts/child.md)
   名前だけで形が分からないときは、[髪型の絵](images/hair.jpg)か[服の絵](images/outfit.jpg)を見る（必要なときだけ）。
2. レシピを書く。必要なのは `who` だけ。書かなかった所は標準になる。

   ```json
   {"name":"ハル","who":"female","hair":"ツインテール","hairColor":"金","eyeColor":"青","outfit":"プルオーバーパーカー","bottom":"プリーツスカート","height":158,"mood":"smile"}
   ```

   - 大人：`name who hair hairColor eyes eyeColor brows browColor mouth skin faceShape aging outfit top bottom height mood`（女性だけ `bust`）
   - 子供：`name who age hair hairColor eyes eyeColor brows mouth skin outfit top bottom shoes mood`
   - `outfit` は上下のセット。片方だけ変えるときは `top` か `bottom` を足す。
3. 作る（ふつうは10〜30秒。PCが混んでいると1分ほど）。

   ```
   node make-character.mjs レシピ.json 出力フォルダー
   ```

   要るのは Node.js 22 以上と、Chrome か Edge だけ。`npm install` は要らない。書きまちがいがあれば、選べる物を並べて教えてくれる。
4. `出力フォルダー/preview.png` を見て、注文どおりか確かめる。
5. 続きは `出力フォルダー/character-kit/README_FOR_AI.md` を読む。Web ページ、ゲーム、動画の場面の作り方がある。Blender・Unity・Godot では `character-kit/character.glb` を使う。

## コマンドを動かせないとき（ふつうのチャット画面など）

レシピと同じ項目を `項目=値` で `&` でつないだリンクを作り、利用者に渡す。開くと、そのキャラが画面に出る。色番号の `#` は付けない。

```
https://kyarameika.pages.dev/#who=female&name=ハル&hair=3&hairColor=C79F64&outfit=C12&bottom=D03&height=158&mood=smile
```

「書き出し」→「AIに渡す一式（ZIP）」で保存したファイルを、ここへ渡してもらう。`#` より後ろはサーバーへ送られない。

## 守ること

- 大きいファイルは読まない（使用量のむだになる）：`parts.json`、`character-data.js`、`three.js`、`character.glb`
- 2人以上作るときは、出力フォルダーを分ける。
- 表にない物（よろい、角、しっぽ、動物、乗り物など）は作れない。近い物を選んだときは、利用者にそう伝える。
- 作品のどこかに「キャラ：ひろたスタジオ @hirota_makes」と書く。商売に使ってよい。3Dデータだけを売る・配り直すのは不可。子供のキャラを性的な内容に使わない。

作るときは、公開中の「きゃらめいかー」（https://kyarameika.pages.dev/ ）をこのPCのブラウザーで裏に開きます。注文したキャラの内容は、外へ送りません。
