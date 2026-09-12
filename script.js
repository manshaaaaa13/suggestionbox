const { createClient } = supabase;
const supabaseUrl = 'https://yoprlrcgjcoodrapbulk.supabase.co'; // replace this
const supabaseKey = 'sb_publishable__m9cYa5L9XOwlh4_BiLO9Q_-Yan7i7V'; // replace this
const db = createClient(supabaseUrl, supabaseKey);

let currentUser = null;

window.onload = async () => {
    applyTheme();
    const savedCode = localStorage.getItem('unsolicited_code');
    if (savedCode) {
        document.getElementById('login-code').value = savedCode;
        await login();
    }
};

function toggleAuth() {
    const loginBox = document.getElementById('login-box');
    const regBox = document.getElementById('register-box');
    if (loginBox.style.display === 'none') {
        loginBox.style.display = 'block'; regBox.style.display = 'none';
    } else {
        loginBox.style.display = 'none'; regBox.style.display = 'block';
    }
}

function toggleProfile() {
    const modal = document.getElementById('profile-modal');
    modal.style.display = modal.style.display === 'none' ? 'flex' : 'none';
}

function closeAdviceModal() {
    document.getElementById('advice-modal').style.display = 'none';
}

function toggleTheme() {
    document.body.classList.toggle('dark-mode');
    const themeIcon = document.getElementById('theme-icon');
    if (document.body.classList.contains('dark-mode')) {
        themeIcon.textContent = '☼'; localStorage.setItem('theme', 'dark');
    } else {
        themeIcon.textContent = '⏾'; localStorage.setItem('theme', 'light');
    }
}

function applyTheme() {
    if (localStorage.getItem('theme') === 'dark') {
        document.body.classList.add('dark-mode');
        document.getElementById('theme-icon').textContent = '☼';
    }
}

async function register() {
    const name = document.getElementById('reg-name').value;
    const phone = document.getElementById('reg-phone').value;
    
    if (!name || phone.length !== 10) return alert("valid name and 10-digit phone required.");

    const generatedCode = Math.random().toString(36).substring(2, 8).toUpperCase();

    const { data, error } = await db.from('profiles').insert([{ 
        display_name: name, phone_number: phone, usercode: generatedCode 
    }]).select();

    if (error) return alert("error: phone number might be taken.");
    
    alert("registered! ur code is: " + generatedCode);
    localStorage.setItem('unsolicited_code', generatedCode);
    document.getElementById('login-code').value = generatedCode;
    login();
}

async function login() {
    const code = document.getElementById('login-code').value.toUpperCase();
    if (!code) return;

    const { data, error } = await db.from('profiles').select('*').eq('usercode', code).single();
    
    if (error || !data) return alert("invalid code.");
    
    currentUser = data;
    localStorage.setItem('unsolicited_code', code);
    document.getElementById('auth-overlay').style.display = 'none';
    document.getElementById('display-usercode').textContent = currentUser.usercode;
    document.getElementById('display-status').textContent = currentUser.status_prompt || 'none';
    
    loadDashboard();
}

async function loadDashboard() {
    loadMyBox();
    loadFriends();
    loadPendingRequests();
}

async function loadPendingRequests() {
    const { data: reqs, error } = await db.from('friendships')
        .select('*')
        .eq('receiver_id', currentUser.id)
        .eq('status', 'pending');

    const section = document.getElementById('pending-requests-section');
    const container = document.getElementById('pending-requests-list');
    container.innerHTML = '';

    if (!reqs || reqs.length === 0) {
        section.style.display = 'none';
        document.querySelector('.profile-btn').innerHTML = 'profile';
        return;
    }

    section.style.display = 'flex';
    document.querySelector('.profile-btn').innerHTML = 'profile <span class="notif-dot"></span>';
    for (let r of reqs) {
        const { data: sender } = await db.from('profiles').select('display_name').eq('id', r.requester_id).single();
        container.innerHTML += `
            <div style="display:flex; justify-content:space-between; align-items:center; margin-top:5px;">
                <span>${sender.display_name}</span>
                <button onclick="acceptFriend('${r.id}')" style="padding: 0.3rem 0.6rem; font-size: 0.8rem;">accept</button>
            </div>
        `;
    }
}

async function acceptFriend(friendshipId) {
    await db.from('friendships').update({ status: 'accepted' }).eq('id', friendshipId);
    alert("friend accepted!");
    loadDashboard();
}

async function addFriend() {
    const phone = document.getElementById('add-friend-phone').value;
    if (!phone) return;

    const { data: friendUser } = await db.from('profiles').select('id').eq('phone_number', phone).single();
    
    if (!friendUser) return alert("no one registered with that number.");

    const { error } = await db.from('friendships').insert([{ 
        requester_id: currentUser.id, 
        receiver_id: friendUser.id 
    }]);

    if (error) alert("request already sent.");
    else alert("friend request sent!");

    document.getElementById('add-friend-phone').value = '';
}

async function updateStatus() {
    const status = document.getElementById('status-input').value;
    await db.from('profiles').update({ status_prompt: status }).eq('id', currentUser.id);
    alert("status updated!");
    document.getElementById('display-status').textContent = status;
    document.getElementById('status-input').value = '';
    loadDashboard(); 
}

async function loadFriends() {
    const { data: links } = await db.from('friendships')
        .select('*')
        .eq('status', 'accepted')
        .or(`requester_id.eq.${currentUser.id},receiver_id.eq.${currentUser.id}`);

    const grid = document.getElementById('friends-grid');
    grid.innerHTML = '';

    if (!links || links.length === 0) {
        grid.style.display = 'block'; 
        grid.innerHTML = '<p style="font-size: 0.9rem; text-align: center; margin-top: 1rem; color: var(--medium);">no friends yet. add some to see their boxes.</p>';
        return;
    }
    
    grid.style.display = 'grid';

    const friendIds = links.map(link => link.requester_id === currentUser.id ? link.receiver_id : link.requester_id);
    
    const { data: friends } = await db.from('profiles').select('*').in('id', friendIds);

    friends.forEach(friend => {
        const box = document.createElement('div');
        box.className = 'friend-box';
        
        // This specific line ensures the friend.id is passed so the unfriend button works
        box.onclick = () => openAdviceModal(friend.usercode, friend.display_name, friend.id);
        
        let bubbleHtml = friend.status_prompt ? `<div class="thought-bubble">${friend.status_prompt}</div>` : '';

        box.innerHTML = `
            ${bubbleHtml}
            <div class="box-icon">📬</div>
            <p class="friend-name">${friend.display_name}</p>
        `;
        grid.appendChild(box);
    });
}

async function sendAdvice() {
    const code = document.getElementById('advice-receiver-code').value;
    const text = document.getElementById('advice-text').value;
    let sender = document.getElementById('advice-sender').value;
    
    if (!text) return alert("type something first.");
    if (!sender) sender = "anon";

    await db.from('advice_slips').insert([{ 
        receiver_code: code, 
        message: text, 
        sender_name: sender,
        sender_id: currentUser.id // Tracks that YOU sent it
    }]);

    alert("dropped in the box!");
    document.getElementById('advice-text').value = '';
    closeAdviceModal();
    loadMyBox('sent'); // Auto-switches to sent tab so you see it
}

async function loadMyBox(type = 'received') {
    document.getElementById('btn-received').style.background = type === 'received' ? 'var(--darker)' : 'var(--medium)';
    document.getElementById('btn-sent').style.background = type === 'sent' ? 'var(--darker)' : 'var(--medium)';

    const feed = document.getElementById('my-box-feed');
    feed.innerHTML = '<p style="text-align:center; font-size: 0.9rem;">loading...</p>';

    let query = db.from('advice_slips').select('*').order('created_at', { ascending: false });

    if (type === 'received') {
        query = query.eq('receiver_code', currentUser.usercode);
    } else {
        query = query.eq('sender_id', currentUser.id);
    }

    const { data } = await query;
    feed.innerHTML = '';
    
    if (!data || data.length === 0) {
        feed.innerHTML = `<p style="text-align:center; font-size: 0.9rem;">no ${type} advice.</p>`;
        return;
    }

    // if we are looking at the sent tab, quickly fetch the real names for those codes
    let nameMap = {};
    if (type === 'sent') {
        const uniqueCodes = [...new Set(data.map(slip => slip.receiver_code))];
        const { data: profiles } = await db.from('profiles')
            .select('usercode, display_name')
            .in('usercode', uniqueCodes);
            
        if (profiles) {
            profiles.forEach(p => nameMap[p.usercode] = p.display_name);
        }
    }

    data.forEach(slip => {
        const item = document.createElement('div');
        item.className = 'vlog-item';
        item.style.flexDirection = 'column';
        item.style.alignItems = 'flex-start';
        item.style.gap = '0.5rem';

        if (type === 'received') {
            let stampHtml = slip.stamp_reaction 
                ? `<div style="align-self: flex-end; background: var(--paper2); padding: 0.2rem 0.6rem; border-radius: 8px; font-weight: bold; font-size: 0.8rem; border: 1.5px solid var(--darker);">${slip.stamp_reaction}</div>` 
                : `<button class="stamp-btn" style="align-self: flex-end;" onclick="reactToAdvice('${slip.id}')">stamp</button>`;

            item.innerHTML = `
                <span class="topic" style="width: 100%;">"${slip.message}" <br><small style="color: var(--medium);">- ${slip.sender_name}</small></span>
                ${stampHtml}
            `;
        } else {
            // swap the code out for their actual display name
            let targetName = nameMap[slip.receiver_code] || 'a friend';
            
            let stampStatus = slip.stamp_reaction 
                ? `<span style="font-weight: bold; color: var(--darker);">${slip.stamp_reaction}</span>` 
                : `<span style="color: var(--medium); font-style: italic;">unstamped</span>`;
                
            item.innerHTML = `
                <span class="topic" style="width: 100%;">"${slip.message}" <br><small style="color: var(--medium);">to: ${targetName}</small></span>
                <div style="align-self: flex-end; font-size: 0.8rem;">reaction: ${stampStatus}</div>
            `;
        }
        feed.appendChild(item);
    });
}

async function reactToAdvice(slipId) {
    let choice = prompt("stamp this advice:\n1 = 👍\n2 = 👎\n3 = ❤️\n4 = 🖕\nor type a custom stamp (max 60 chars):");
    
    if (!choice) return; // they hit cancel
    
    let reaction = choice;
    if (choice === '1') reaction = '👍';
    if (choice === '2') reaction = '👎';
    if (choice === '3') reaction = '❤️';
    if (choice === '4') reaction = '🖕';
    
    // enforce the 60 char limit
    if (reaction.length > 60) reaction = reaction.substring(0, 60);

    const { error } = await db.from('advice_slips')
        .update({ stamp_reaction: reaction })
        .eq('id', slipId);

    if (!error) {
        loadMyBox(); // refreshes the box to instantly show the new stamp
    }
}
function openAdviceModal(code, name, id) {
    document.getElementById('advice-target-name').textContent = `advice for ${name}`;
    document.getElementById('advice-receiver-code').value = code;
    document.getElementById('advice-receiver-id').value = id; // saves it for the unfriend function
    document.getElementById('advice-modal').style.display = 'flex';
}

async function unfriend() {
    const friendId = document.getElementById('advice-receiver-id').value;
    
    // catches the error if the ID didn't load properly
    if (!friendId) return alert("error: couldn't find friend ID."); 
    
    if (!confirm("are u sure u want to remove them?")) return;

    // checks and deletes the link regardless of who sent the original request
    await db.from('friendships').delete().match({ requester_id: currentUser.id, receiver_id: friendId });
    await db.from('friendships').delete().match({ requester_id: friendId, receiver_id: currentUser.id });

    alert("friend removed.");
    closeAdviceModal();
    loadDashboard(); 
}