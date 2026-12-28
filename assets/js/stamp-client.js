/* All games use the same Supabase project and browser session. */
(() => {
  "use strict";
  let initPromise;
  const db = () => {
    if (typeof kabaDb === "undefined") throw new Error("Supabase client is unavailable");
    return kabaDb;
  };
  async function initialize() {
    const client = db();
    const sessionResult = await client.auth.getSession();
    if (sessionResult.error) throw sessionResult.error;
    let user = sessionResult.data.session?.user;
    if (!user) {
      const result = await client.auth.signInAnonymously();
      if (result.error) throw result.error;
      user = result.data.user;
    }
    if (!user?.id) throw new Error("User ID is unavailable");
    // Insert only when absent; do not overwrite an existing nickname.
    const { error } = await client.from("kaba_users")
      .insert({user_id: user.id});
    if (error && error.code !== "23505") throw error;
    return user.id;
  }
  function userId() {
    if (!initPromise) initPromise = initialize().catch(error => {
      initPromise = undefined;
      throw error;
    });
    return initPromise;
  }
  async function award(gameId) {
    if (!/^game[1-9][0-9]*$/.test(gameId)) throw new Error("Invalid game ID");
    const id = await userId();
    const {error} = await db().from("kaba_stamps").insert({user_id:id,game_id:gameId});
    if (error?.code === "23505") return {earned:false};
    if (error) throw error;
    return {earned:true};
  }
  async function card() {
    const id = await userId();
    const [profile, stamps] = await Promise.all([
      db().from("kaba_users").select("nickname").eq("user_id",id).single(),
      db().from("kaba_stamps").select("game_id,created_at").eq("user_id",id).order("created_at")
    ]);
    if (profile.error) throw profile.error;
    if (stamps.error) throw stamps.error;
    return {nickname:profile.data.nickname,stamps:stamps.data};
  }
  async function setNickname(value) {
    const nickname = String(value).trim() || null;
    if (nickname && Array.from(nickname).length > 24) throw new Error("ニックネームは24文字以内です");
    const id = await userId();
    const {error} = await db().from("kaba_users").update({nickname}).eq("user_id",id);
    if (error) throw error;
  }
  window.KabaStamp = Object.freeze({award,card,setNickname});
})();
