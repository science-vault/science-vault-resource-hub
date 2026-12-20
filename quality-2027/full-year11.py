import json,math,random
from pathlib import Path
from collections import Counter
G=9.8
F=lambda x:f'{x:.3g}'
packs={}
def add(k,ref,body,trap,question,answer,wrong1,wrong2,calc):
 packs[k]=(ref,body,trap,[question,[answer,wrong1,wrong2],0,answer+'. '+trap],calc)
def p(question,*steps,check):return {'question':question,'working':'<br>'.join(f'{j+1}. {x}' for j,x in enumerate(steps)),'check':check}
def simple(k,ref,body,trap,q,a,b,c,scenario,solution,extension):
 def gen(n):
  cases=[(q,a),(scenario,solution),(f'Correct this claim: {trap}',body),(extension,body+' Apply this reasoning to the stated comparison.'),
  (f'Explain a limitation of the model used for {k}.',trap),(f'Identify the relevant physical principle and explain how it predicts the observation in this case: {scenario}',solution)]
  x,y=cases[n%len(cases)]
  return p(x,y,check=trap)
 add(k,ref,body,trap,q,a,b,c,gen)
I='Science Inquiry Skills'; M='Unit 1 — linear motion and forces'; E='Unit 1 — mechanical energy and momentum'; T='Unit 1 — thermal physics'; W='Unit 2 — waves'; N='Unit 2 — nuclear physics'; C='Unit 2 — electrical physics'
add('units',I,'A measured quantity requires a number and a unit. SI prefixes multiply the underlying unit by powers of ten. Convert time, distance and mass before substitution. Derived units can be checked by replacing the equation variables with their base units, such as N = kg m s⁻². Scientific notation separates scale from significant digits.','Do not treat a squared unit conversion as a linear conversion: 1 cm² = 10⁻⁴ m².','Which is the SI unit of energy?','kg m² s⁻²','kg m s⁻²','kg m⁻²','',) if False else None
def units(n):
 a=12+3*n%79;b=2+n%7; v=a/3.6
 return p(f'Convert {a} km/h to m/s, then convert {b} cm² to m² and express both in scientific notation.',f'v={a}×1000/3600={v:.3e} m/s.',f'A={b}×(0.01)²={b*1e-4:.3e} m².',check='Both length dimensions must be converted in an area.')
add('units',I,'A measurement consists of a numerical value and unit. Derived SI units follow from the defining equations. Convert speed by multiplying by 1000 m/km and dividing by 3600 s/h. A square or cubic conversion applies the length conversion to every dimension. Scientific notation separates a coefficient between one and ten from a power of ten.','A squared unit conversion is not a linear conversion.','What is 1 cm² in m²?','10⁻⁴ m²','10⁻² m²','10² m²',units)
def sig(n):
 a=12.15+n%13/10;b=3.2+n%7/10
 return p(f'A rectangle measures {a:.2f} cm by {b:.1f} cm. Find its area and express the final result to the appropriate significant figures in m².',f'A={a:.2f}×{b:.1f}={a*b:.5f} cm².',f'A={a*b*1e-4:.2g} m² (2 significant figures).',check='Keep unrounded intermediate values; the least precise factor limits the reported product.')
add('sigfig',I,'Significant figures represent meaningful digits in a measurement. For products and quotients, report to the least number of significant figures among the measurements; for addition and subtraction the least precise decimal place governs. Exact counts and defined conversion factors do not limit precision. Retain extra digits until the final result.','Trailing zeros in a decimal number may be significant; leading zeros merely locate the decimal point.','How many significant figures are in 0.00420?','Three','Two','Five',sig)
def algebra(n):
 u=2+n%9;a=1+n%7;t=3+n%8;v=u+a*t
 return p(f'A cart changes velocity from {u} to {v} m/s in {t} s. Rearrange v=u+at to determine acceleration, then use the result to predict v after {t+2} s.',f'v−u=at; a=(v−u)/t=({v}−{u})/{t}={a} m/s².',f'v={u}+{a}×{t+2}={u+a*(t+2)} m/s.',check='Apply equal operations to both sides and verify dimensions.')
add('algebra',I,'An equation describes a relationship between physical variables. Isolate an unknown by applying inverse operations to both sides; perform algebra before substituting values. For a squared unknown take the physically appropriate root and check its sign or direction from the scenario.','Do not cancel terms that are being added rather than multiplied.','Rearrange v=u+at for t.','(v−u)/a','v/(u+a)','(u−v)/a',algebra)
def uncertainty(n):
 a=10+n%9;b=4+n%6;da=.2;db=.1
 return p(f'A rectangle measures ({a:.1f} ± {da}) cm by ({b:.1f} ± {db}) cm. Calculate area and conservative absolute uncertainty.',f'A={a}×{b}={a*b} cm².',f'ΔA/A=Δa/a+Δb/b={da}/{a}+{db}/{b}={F(da/a+db/b)}.',f'ΔA={F(a*b*(da/a+db/b))} cm² (before reporting-rounding).',check='This is a first-order worst-case uncertainty model, not a statistical independence assumption.')
add('uncertainty',I,'Absolute uncertainty uses the measured unit; relative uncertainty is Δx/x and percentage uncertainty multiplies this by 100. For a sum or difference, a conservative bound adds absolute uncertainties; for products and quotients add fractional uncertainties. A fixed instrument offset is systematic; repeating observations estimates random variability but does not remove this offset.','Accuracy is agreement with a reference value; precision is closeness among repeated readings.','What does repeated measurement mainly assess?','Random variability','A fixed calibration offset','The exact true value',uncertainty)
def graph(n):
 x=2+n%5;y=3+n%7;m=2+n%4;b=1+n%3
 return p(f'A linear calibration passes through ({x}, {m*x+b}) and ({x+y}, {m*(x+y)+b}) with horizontal axis in seconds and vertical axis in metres. Determine gradient and intercept.',f'gradient=Δd/Δt=({m*(x+y)+b}−{m*x+b})/({y})={m} m/s.',f'intercept=d−mt={m*x+b}−{m}×{x}={b} m.',check='Use well-separated points on the best-fit line, not necessarily raw observations.')
add('graph',I,'Graphs reveal relationships rather than merely display values. Select scales with labelled quantities and units; plot independent variable horizontally, dependent vertically. Use a best-fit line consistent with data and uncertainties. Gradient is rise over run with units, and intercept tests offsets or initial conditions. Extrapolation beyond the sampled domain is less reliable.','Do not force a trend line through zero unless model and measurements justify it.','The slope of a distance–time graph has units of…','m/s','m/s²','s/m',graph)
def vector(n):
 x=3+n%8;y=4+n%9
 return p(f'A student walks {x} m east then {y} m north. Determine distance, displacement magnitude and direction.',f'distance={x}+{y}={x+y} m.',f'|s|=√({x}²+{y}²)={F(math.hypot(x,y))} m.',f'θ=tan⁻¹({y}/{x})={F(math.degrees(math.atan2(y,x)))}° north of east.',check='Displacement joins the start and finish; distance is total path length.')
add('vector',M,'A scalar has magnitude only; a vector also has direction. Resolve vectors into perpendicular signed components, then add corresponding components. For perpendicular components magnitude is the square root of the sum of squares, with direction from inverse tangent adjusted for quadrant. Distance is path length; displacement is net change of position.','A negative component means opposite chosen positive direction, not negative magnitude.','Which is a vector?','Displacement','Speed','Distance',vector)
def motion(n):
 u=2+n%9;a=1+n%4;t=3+n%7;v=u+a*t;s=u*t+.5*a*t*t
 return p(f'A cart initially moving at {u} m/s accelerates uniformly at {a} m/s² for {t} s. Determine final velocity, displacement and average velocity.',f'v=u+at={u}+{a}×{t}={v} m/s.',f's=ut+½at²={u}×{t}+0.5×{a}×{t}²={F(s)} m.',f'v_avg=s/t={F(s/t)} m/s.',check='The average of initial and final velocities applies only for constant acceleration.')
add('motion',M,'Velocity is rate of displacement change, whereas speed is rate of distance travelled. Acceleration is rate of change of velocity; its sign depends on the chosen axis. Uniform acceleration permits v=u+at, s=ut+½at² and v²=u²+2as. A velocity–time graph slope is acceleration and its signed area is displacement.','Negative acceleration does not always mean slowing down: compare signs of v and a.','Which is the signed area under a velocity–time graph?','Displacement','Acceleration','Speed',motion)
def fall(n):
 h=8+n%15; t=math.sqrt(2*h/G)
 return p(f'A ball is dropped from rest {h} m above the ground. Ignore drag. Determine fall time and impact velocity using upward positive.',f's=−{h} m, u=0, a=−9.8 m/s².',f'−{h}=−4.9t²; t=√({h}/4.9)={F(t)} s.',f'v=−9.8×{F(t)}≈−{F(G*t)} m/s (down).',check='The negative velocity indicates direction; use the unrounded time.')
add('fall',M,'Free fall is motion for which gravity is the only significant force. Near Earth, acceleration is approximately 9.8 m/s² down regardless of whether the object is rising or falling. With upward chosen positive, both acceleration and downward displacement are negative. At the apex velocity can be zero momentarily even though acceleration remains nonzero.','Mass does not change ideal free-fall acceleration.','At the highest point of a vertical throw, what is acceleration?','9.8 m/s² downward','Zero','Upward',fall)
def force(n):
 m=4+n%15;f=30+n%45;r=5+n%9
 return p(f'A {m} kg trolley is pulled horizontally with {f} N; friction is {r} N. Find the normal reaction and acceleration.',f'W=mg={F(m*G)} N downward; vertical force balance gives N={F(m*G)} N upward.',f'ΣF={f}−{r}={f-r} N; a=ΣF/m={F((f-r)/m)} m/s² toward pull.',check='The net force, not the applied force alone, determines acceleration.')
add('force',M,'Newton’s first law describes constant velocity when net external force is zero. The second law relates vector net force to acceleration, ΣF=ma. Isolate the body and draw weight, normal, tension and friction where applicable. The third law connects equal and opposite forces on different interacting objects. Weight is gravitational force mg; mass describes inertia.','Third-law partners act on different bodies and cannot cancel on the same free-body diagram.','Which pair is a third-law pair?','Earth pulls cart; cart pulls Earth','Cart weight and floor normal on cart','Cart weight and cart acceleration',force)
def connected(n):
 a=4+n%8;b=2+n%5;f=24+n%13;acc=f/(a+b)
 return p(f'Two carts of masses {a} kg and {b} kg are connected by a light string on a frictionless track. A horizontal force {f} N pulls the leading {a} kg cart. Find acceleration and string tension.',f'Whole system: a={f}/({a}+{b})={F(acc)} m/s².',f'Isolate trailing cart: T={b}a={F(b*acc)} N.',check='The internal tension cancels in the system equation but accelerates the trailing cart.')
add('connected',M,'Connected bodies share acceleration along a taut inextensible connector. Treat both as a system to eliminate internal tension and find acceleration, then isolate one body for its tension. Include external friction and weight components when appropriate. A massless ideal string transmits uniform tension only when ideal pulley assumptions apply.','Do not set tension equal to applied force while the leading mass is accelerating.','Why analyse the combined system first?','Internal tension cancels','Both bodies have zero acceleration','Tension equals weight',connected)
def friction(n):
 m=4+n%9;mu=.15+(n%6)*.05;ang=15+(n%5)*5;Nn=m*G*math.cos(math.radians(ang));down=m*G*math.sin(math.radians(ang));fr=mu*Nn
 return p(f'A {m} kg block is already sliding down a {ang}° incline with kinetic friction coefficient {mu:.2f}. Find normal force, friction and signed acceleration down the plane.',f'N=mgcosθ={F(Nn)} N.',f'f_k=μ_kN={F(fr)} N uphill.',f'a=(mgsinθ−f_k)/m={F((down-fr)/m)} m/s² (positive downhill).',check='If acceleration is negative the downhill-moving block slows; static friction would require a separate check after stopping.')
add('friction',M,'Static friction adjusts up to μ_sN to oppose impending relative sliding. Kinetic friction has magnitude μ_kN in the simple sliding model and opposes motion relative to the surface. On an incline, resolve weight parallel (mg sinθ) and perpendicular (mg cosθ). Only the perpendicular component is balanced by the normal when no other perpendicular forces act.','Static friction is not always equal to μ_sN; that is its limiting magnitude.','On a simple incline which weight component acts down the slope?','mg sinθ','mg cosθ','mg alone',friction)
def momentum(n):
 a=2+n%6;b=3+n%7;u=3+n%8;v=a*u/(a+b)
 return p(f'A {a} kg cart moving at {u} m/s sticks to a stationary {b} kg cart. Assume negligible external impulse. Find final speed and mechanical kinetic energy lost.',f'p_i={a}×{u}={a*u} kg m/s; p_f=({a}+{b})v.',f'v={F(v)} m/s.',f'ΔK_loss=½({a})({u})²−½({a+b})v²={F(.5*a*u*u-.5*(a+b)*v*v)} J.',check='Momentum is conserved; kinetic energy may transform to sound, internal energy or deformation.')
add('momentum',E,'Momentum p=mv is a vector. In an isolated system total momentum before and after an interaction is equal. Impulse J=F_avgΔt=Δp; longer stopping time for the same momentum change lowers average force. In elastic collisions kinetic energy is also conserved; in inelastic collisions it is not, although total energy remains conserved.','Momentum is conserved for an isolated collision even when the objects stick together.','For identical momentum change, doubling collision duration changes average force to…','Half','Double','The same',momentum)
def impulse(n):
 m=.2+.05*(n%8);u=4+n%8;v=2+n%6;t=.05+.01*(n%7)
 return p(f'A {m:.2f} kg ball moving east at {u} m/s rebounds west at {v} m/s over {t:.2f} s. Calculate impulse and average force, east positive.',f'Δp=m(v_f−v_i)={m:.2f}(−{v}−{u})={F(-m*(u+v))} N s.',f'F_avg=Δp/Δt={F(-m*(u+v)/t)} N (west).',check='Reversal makes the change in momentum a sum of magnitudes with the correct sign.')
add('impulse',E,'Impulse is the signed area under a force–time graph; for a constant or average force J=FΔt. The impulse equals change of momentum, not simply final momentum. Safety devices extend the time over which a person changes velocity so the average force decreases, while total impulse can remain unchanged.','Momentum reversal requires using opposite signs for initial and final velocity.','Impulse equals…','Change in momentum','Change in mass','Final acceleration',impulse)
def energy(n):
 m=2+n%9;h=3+n%8;v=2+n%5
 return p(f'A {m} kg object starts at height {h} m moving at {v} m/s. Find initial mechanical energy and speed at ground level with negligible drag.',f'E=½mv²+mgh={F(.5*m*v*v+m*G*h)} J.',f'½mv_f²=E; v_f=√(v²+2gh)={F(math.sqrt(v*v+2*G*h))} m/s.',check='Mechanical energy is conserved only when nonconservative energy transfers are negligible.')
add('energy',E,'Kinetic energy is ½mv² and near-Earth gravitational potential energy is mgh relative to a chosen zero level. Work by the resultant force equals change in kinetic energy. In the absence of dissipative transfers mechanical energy is conserved. Energy bar charts identify initial stores, transfers and final stores; friction commonly transfers mechanical energy to internal energy.','Energy is not destroyed by friction; mechanical energy is transformed.','Doubling speed at fixed mass changes kinetic energy by…','Factor four','Factor two','Factor one-half',energy)
def work(n):
 f=20+n%25;d=3+n%9;a=30+n%3*15;t=2+n%6;w=f*d*math.cos(math.radians(a))
 return p(f'A force of {f} N acts at {a}° to a displacement of {d} m over {t} s. Calculate work by the force and average power.',f'W=Fdcosθ={F(w)} J.',f'P=W/t={F(w/t)} W.',check='Use the force component parallel to displacement, not the perpendicular component.')
add('work',E,'Work is energy transfer due to a force through displacement: W=Fs cosθ. Positive work adds energy; negative work removes kinetic energy from the system in the net-work model. Power measures rate of energy transfer, P=W/t and for steady motion P=Fv cosθ. Efficiency compares useful output with total input.','A force perpendicular to displacement does zero work, despite being nonzero.','What is the work done by a force perpendicular to displacement?','Zero','Maximum','Negative always',work)
def thermal(n):
 m=.2+.05*(n%8);c=4200;dt=8+n%15
 return p(f'{m:.2f} kg of water warms by {dt} °C with negligible energy loss. Calculate required energy and mean heater power if transfer takes 120 s.',f'Q=mcΔT={m:.2f}×4200×{dt}={F(m*c*dt)} J.',f'P=Q/t={F(m*c*dt/120)} W.',check='Temperature differences in kelvin and degrees Celsius have the same numerical size.')
add('thermal',T,'Temperature relates to the average kinetic energy of particles; internal energy includes microscopic kinetic and potential energy and depends on amount and state. Heating without a state change is modelled by Q=mcΔT; specific heat capacity is energy per kilogram per kelvin. Heat is energy in transit due to temperature difference, not a substance stored in an object.','Equal temperature does not imply equal internal energy.','Which unit belongs to specific heat capacity?','J kg⁻¹ K⁻¹','J kg K','J K⁻¹',thermal)
def latent(n):
 m=.1+.025*(n%9);L=334000;c=4200;dt=5+n%16
 return p(f'{m:.3f} kg ice at 0 °C melts completely, then the water warms to {dt} °C. Find energy for each stage and total.',f'Q_melt=mL={F(m*L)} J.',f'Q_warm=mcΔT={F(m*c*dt)} J.',f'Q_total={F(m*L+m*c*dt)} J.',check='Use latent heat during change of state and specific heat capacity during temperature change.')
add('latent',T,'During a phase change at fixed pressure, added energy changes intermolecular potential energy rather than temperature. Use Q=mL for melting or boiling and Q=mcΔT before or after. Read heating curves by distinguishing sloping temperature-change regions from near-horizontal phase-change regions. Vaporisation generally requires considerably more energy than melting.','A flat heating curve does not mean energy input has stopped.','Which quantity is constant during an ideal melting plateau?','Temperature','Internal energy','Liquid fraction',latent)
def calor(n):
 mh=.1+.02*(n%7);mc=.2+.02*(n%8);th=55+n%15;tc=20;tf=(mh*th+mc*tc)/(mh+mc)
 return p(f'Mix {mh:.2f} kg water at {th} °C with {mc:.2f} kg water at {tc} °C in an insulated cup of negligible heat capacity. Find equilibrium temperature.',f'Heat lost=heat gained: {mh:.2f}c({th}−T)={mc:.2f}c(T−{tc}).',f'T=({mh:.2f}×{th}+{mc:.2f}×{tc})/({mh:.2f}+{mc:.2f})={F(tf)} °C.',check='Equilibrium temperature must lie between initial temperatures. Real containers absorb some energy.')
add('calorimetry',T,'Objects in thermal contact transfer energy from higher to lower temperature until equilibrium. For an insulated system, energy lost by warmer components equals energy gained by cooler components. Include calorimeter heat capacity and relevant phase changes where necessary. Compare theoretical temperature with measured temperature and identify environmental losses.','Do not average temperatures without accounting for mass and heat capacity.','At thermal equilibrium, which is equal?','Temperature','Mass','Internal energy',calor)
simple('heattransfer',T,'Conduction transfers energy by microscopic interactions; convection transfers energy through bulk movement of fluid; thermal radiation transfers energy electromagnetically and can cross vacuum. Insulation reduces transfer rate. A heat pump transfers thermal energy from cooler to warmer surroundings using external work, and its heating coefficient of performance can exceed one because delivered heat includes environmental energy.','Do not confuse heat-pump coefficient of performance with an energy-creation efficiency.','Which process transfers heat through a vacuum?','Radiation','Convection','Conduction','Explain why a shiny surface and trapped air each affect heat loss.','Low-emissivity surfaces reduce radiative exchange; trapped air reduces bulk convection and conduction.','Compare energy transfers in an electric resistance heater and a heat pump.')
def wave(n):
 f=20+n%70;l=.2+.05*(n%9);v=f*l
 return p(f'A mechanical wave has frequency {f} Hz and wavelength {l:.2f} m. Find period and speed. In a second medium its speed is half; calculate its new wavelength.',f'T=1/f={F(1/f)} s.',f'v=fλ={F(v)} m/s.',f'Frequency remains fixed by source; λ₂=v₂/f={F(l/2)} m.',check='The source sets frequency across a stationary boundary; speed and wavelength may change.')
add('wave',W,'Waves transfer energy without net bulk transport of the medium. Transverse oscillations are perpendicular to propagation; longitudinal oscillations are parallel. Wavelength is distance between equal-phase points, period time per cycle and frequency cycles per second. The wave relation v=fλ connects speed, frequency and wavelength.','Amplitude is not wavelength; increasing amplitude does not necessarily change speed.','Which quantity remains fixed at a stationary boundary?','Frequency','Wavelength','Wave speed',wave)
def reflection(n):
 t=.2+.05*(n%9);v=343
 return p(f'A sound pulse returns from a wall after {t:.2f} s. Use sound speed {v} m/s to find distance to the wall; predict echo time for double distance.',f'Total path=v t={F(v*t)} m.',f'distance=vt/2={F(v*t/2)} m.',f'At twice the distance t₂=2t={F(2*t)} s.',check='The echo travels both outward and back.')
add('reflection',W,'Reflection returns a wave at a boundary. For rays the angle of incidence equals the angle of reflection, measured from the normal. An echo is a reflected sound pulse, and round-trip distance equals speed times elapsed time. A fixed-end string pulse reflects inverted; a free end reflects without inversion.','An echo distance is not the full round-trip path length.','Angles in reflection are measured from…','The normal','The surface','The horizontal always',reflection)
def refraction(n):
 n1=1.0;n2=1.3+.05*(n%8);i=20+n%6*5;r=math.degrees(math.asin(n1*math.sin(math.radians(i))/n2));crit=math.degrees(math.asin(n1/n2))
 return p(f'Light enters material of refractive index {n2:.2f} from air at incidence {i}°. Find refracted angle and critical angle for reverse travel.',f'Snell: sin r=sin({i}°)/{n2:.2f}; r={F(r)}°.',f'For reverse direction sin c=1/{n2:.2f}; c={F(crit)}°.',check='Total internal reflection requires travel from higher to lower refractive index and incidence above critical angle.')
add('refraction',W,'Refraction occurs because wave speed changes at a boundary, while source frequency stays constant. For light n=c/v; Snell’s law n₁sinθ₁=n₂sinθ₂ uses angles to the normal. Total internal reflection requires incidence in the higher-index medium and an angle greater than the critical angle. At normal incidence speed changes without bending.','A ray bends towards the normal on entering a slower medium, not necessarily towards the surface.','When is total internal reflection possible?','High to low index above critical angle','Low to high index at any angle','At every boundary',refraction)
def interference(n):
 f=200+n%100;g=f+2+n%9
 return p(f'Two sound sources have frequencies {f} Hz and {g} Hz. Find beat frequency and beat period.',f'f_beat=|f₂−f₁|={g-f} Hz.',f'T_beat=1/f_beat={F(1/(g-f))} s.',check='Beats are amplitude variations from superposition of close frequencies, not a third independent source.')
add('interference',W,'Superposition adds signed displacements where waves overlap. In-phase waves reinforce; opposite-phase equal-amplitude waves cancel. Path differences of integer wavelengths give constructive interference for initially coherent in-phase sources; half-integer wavelengths give destructive interference. Close frequencies produce beats with f_beat=|f₁−f₂|.','Destructive interference does not imply energy has vanished everywhere; interference redistributes intensity.','Initially in-phase coherent waves with path difference λ produce…','Constructive interference','Destructive interference','No interference',interference)
def standing(n):
 L=.4+.05*(n%9);v=120+n%70;order=1+n%4
 return p(f'A string fixed at both ends has length {L:.2f} m and wave speed {v} m/s. Find its fundamental and harmonic number {order}.',f'λ₁=2L={2*L:.2f} m; f₁=v/2L={F(v/(2*L))} Hz.',f'f_{order}={order}f₁={F(order*v/(2*L))} Hz.',check='Fixed ends are displacement nodes; integer half-wavelengths fit the string.')
add('standing',W,'Standing waves arise from superposition of oppositely travelling waves of equal frequency and amplitude. Nodes have zero displacement and antinodes maximum amplitude. For both-fixed strings and open-open pipes, λ_n=2L/n. For open-closed pipes only odd harmonics fit the ideal boundary conditions. Resonance occurs when driving frequency matches a natural mode.','Adjacent nodes are half a wavelength apart; a node to adjacent antinode is a quarter wavelength.','At a standing-wave displacement node, amplitude is…','Zero','Maximum','Half the wavelength',standing)
def pipe(n):
 L=.25+.05*(n%9);v=343;harm=1+2*(n%3)
 return p(f'An ideal pipe closed at one end is {L:.2f} m long. Calculate fundamental frequency and harmonic {harm}, using sound speed 343 m/s.',f'Closed end displacement node, open end antinode: λ₁=4L={4*L:.2f} m.',f'f₁=343/(4L)={F(v/(4*L))} Hz.',f'f_{harm}={harm}f₁={F(harm*v/(4*L))} Hz.',check='Only odd harmonics occur in an ideal closed-open pipe; practical end corrections alter effective length.')
add('pipe',W,'An open-open pipe has displacement antinodes at both ends and supports all integer harmonics. A closed-open pipe has a node at the closed end and an antinode at the open end; L=(2j−1)λ/4. Resonance lengths at a fixed frequency are separated by λ/2, permitting a speed-of-sound estimate. End correction makes effective length slightly longer than physical length.','Do not use all integer harmonics for a closed-open pipe.','Successive resonant lengths of a closed-open pipe differ by…','λ/2','λ/4','λ',pipe)
def half(n):
 h=2+n%9;j=1+n%4;A=80+16*(n%7)
 return p(f'A sample has initial activity {A} Bq and half-life {h} days. Find activity after {j*h} days and fraction remaining.',f'Number of half-lives={j*h}/{h}={j}.',f'A=A₀(½)ⁿ={A}×(½)^{j}={F(A/2**j)} Bq.',f'Fraction=1/{2**j}; {F(100/2**j)}% remains.',check='Half-life describes statistical decay of a population, not the decay time of any individual nucleus.')
add('half',N,'Activity is decays per second (Bq). Radioactive decay is random for individual nuclei but predictable statistically in large populations. Equal time intervals of one half-life halve the remaining number of unstable nuclei and source activity. Subtract background count rate before analysing measurements; a count rate is not necessarily equal to true source activity because detection efficiency may be less than one.','Half-life does not mean all nuclei decay after two half-lives.','After three half-lives, what fraction remains?','1/8','1/3','Zero',half)
simple('decay',N,'Nuclides are represented by mass number A and atomic number Z. Alpha decay emits a helium-4 nucleus, decreasing A by four and Z by two. Beta-minus decay converts a neutron into a proton, emitting an electron and antineutrino; A remains constant, Z increases by one. Gamma emission removes excitation energy without changing A or Z. Nuclear equations conserve total charge and nucleon number.','An electron emitted in beta decay is produced in the nuclear transformation, not ejected from an electron shell.','Which decay changes Z but not A?','Beta-minus','Alpha','Gamma','A nucleus with A=238, Z=92 emits an alpha particle. Find daughter numbers.','A=234 and Z=90, conserving nucleons and charge.','Compare the changes in A and Z for alpha, beta-minus and gamma emissions.')
def dose(n):
 m=.2+.05*(n%9);e=(2+n%8)*1e-4;w=1 if n%2 else 20
 return p(f'A {m:.2f} kg tissue model absorbs {e:.2g} J from radiation with weighting factor {w}. Calculate absorbed dose and equivalent dose.',f'D=E/m={F(e/m)} Gy.',f'H=w_R D={w}×{F(e/m)}={F(w*e/m)} Sv.',check='This is an ideal educational model, not a clinical exposure assessment.')
add('dose',N,'Ionising radiation can transfer enough energy to remove electrons from atoms. Absorbed dose D=energy/mass is measured in gray; equivalent dose H=w_R D accounts for radiation type and uses sievert. Exposure risk also depends on tissue, dose distribution and context. Compare shielding, distance and time qualitatively under teacher supervision; simulations are preferred for student work.','Becquerel measures activity, not dose. Equivalent and effective dose are distinct quantities.','Which unit represents absorbed dose?','Gray','Becquerel','Watt',dose)
def nuclear(n):
 dm=(.001+n%8*.001);u=1.66054e-27;c=3e8;energy=dm*u*c*c
 return p(f'A nuclear reaction has mass decrease {dm:.3f} u. Use 1 u=1.66054×10⁻²⁷ kg and c=3.00×10⁸ m/s. Find released energy in joules and MeV.',f'Δm={dm:.3f}×1.66054×10⁻²⁷={F(dm*u)} kg.',f'E=Δmc²={F(energy)} J.',f'E={F(energy/1.60218e-13)} MeV using 1 MeV=1.60218×10⁻¹³ J.',check='Use total mass of initial minus final products consistently; positive mass decrease indicates energy release.')
add('nuclear',N,'The mass of a bound nucleus is less than that of its separated nucleons. Binding energy corresponds to this mass difference via E=Δmc². Binding energy per nucleon helps compare relative nuclear stability. Fission splits heavy nuclei and fusion joins light nuclei; both can release energy when products have greater binding energy per nucleon. In reactors, heat transfer can drive electricity generation.','Conserve nucleon number and electric charge in nuclear equations; mass alone is not conserved separately from energy.','Why can fusion of light nuclei release energy?','Products have greater binding energy per nucleon','All mass disappears','Electrons provide the nuclear energy',nuclear)
def current(n):
 i=.2+.1*(n%9);t=15+n%30;v=3+n%10;q=i*t
 return p(f'A circuit carries current {i:.2f} A for {t} s across a component with {v} V potential difference. Calculate charge and energy transferred.',f'Q=It={F(q)} C.',f'E=VQ={F(v*q)} J.',f'P=VI={F(v*i)} W.',check='Current is charge flow rate; voltage is energy transferred per unit charge.')
add('current',C,'Electric charge is conserved and measured in coulombs. Current I=ΔQ/Δt is flow rate of charge; conventional current points in the direction positive charge would move. Potential difference V=W/Q measures energy transferred per unit charge. Ammeters are connected in series and voltmeters in parallel; ideal instruments minimally perturb the circuit.','Current is not consumed in a component; energy is transferred.','Where is a voltmeter connected?','Parallel across component','Series with component','Across an open switch only',current)
def ohm(n):
 R=5+n%17;I=.1+.05*(n%9);V=R*I
 return p(f'An ohmic resistor of {R} Ω carries {I:.2f} A. Calculate potential difference, power and energy in 60 s.',f'V=IR={F(V)} V.',f'P=I²R={F(I*I*R)} W.',f'E=Pt={F(60*I*I*R)} J.',check='Ohm’s law applies when resistance is constant under unchanged physical conditions.')
add('ohm',C,'Resistance R=V/I quantifies opposition to current. An ohmic conductor has a linear I–V relationship at constant physical conditions. For a V versus I graph, slope equals resistance; for I versus V, slope equals conductance. Filament lamps often become more resistive as temperature rises. Wire resistance depends on material, length and cross-sectional area: R=ρL/A.','A nonlinear I–V curve means V/I changes with operating point; do not assume constant R.','The gradient of V against I for an ohmic resistor is…','Resistance','Current','Power',ohm)
def power(n):
 v=6+n%12;i=.2+.1*(n%7);t=30+n%90
 return p(f'A low-voltage device uses {v} V and {i:.2f} A for {t} s. Calculate power and energy.',f'P=VI={F(v*i)} W.',f'E=Pt={F(v*i*t)} J.',f'E={F(v*i*t/3.6e6)} kWh.',check='A kilowatt-hour is energy, not power; 1 kWh=3.6 MJ.')
add('power',C,'Electrical power is rate of electrical energy transfer: P=VI. For an ohmic resistor, P=I²R=V²/R. The useful expression depends on what is known and what is held constant. Energy E=Pt uses seconds for joules or hours with kilowatts for kWh. Comparing devices requires energy consumption over actual operating time.','At fixed voltage higher resistance reduces power; at fixed current higher resistance increases power.','Which is a unit of energy?','kWh','kW','A',power)
def series(n):
 r1=4+n%9;r2=6+n%11;v=6+n%10;i=v/(r1+r2)
 return p(f'{r1} Ω and {r2} Ω resistors are in series across {v} V. Find equivalent resistance, current and voltage drops.',f'R_eq={r1}+{r2}={r1+r2} Ω.',f'I={v}/{r1+r2}={F(i)} A.',f'V₁=IR₁={F(i*r1)} V; V₂=IR₂={F(i*r2)} V.',check='Voltage drops sum to supply voltage; current is the same through each series component.')
add('series',C,'A series circuit has one current path. The same current passes through every component, while potential differences add around the loop. Equivalent resistance is the sum of individual resistances. For an ideal source, a larger series resistance reduces current; the voltage divider allocates voltage in proportion to resistance.','Do not divide current equally among series components; current is identical through all.','Two equal series resistors across 12 V each have voltage…','6 V','12 V','0 V',series)
def parallel(n):
 r1=4+n%9;r2=6+n%11;v=6+n%10;i=v/r1+v/r2
 return p(f'{r1} Ω and {r2} Ω resistors are in parallel across {v} V. Find branch currents, total current and equivalent resistance.',f'I₁={v}/{r1}={F(v/r1)} A; I₂={v}/{r2}={F(v/r2)} A.',f'I_total=I₁+I₂={F(i)} A.',f'R_eq=V/I_total={F(v/i)} Ω.',check='Equivalent resistance is below the smaller branch resistance.')
add('parallel',C,'Parallel branches share the same potential difference across their endpoints. Charge conservation gives total current as sum of branch currents. The reciprocal of equivalent resistance equals sum of reciprocal branch resistances. Adding a branch decreases equivalent resistance for ideal positive resistors. Combination circuits are reduced in stages using shared nodes rather than drawing position.','Two resistors are only parallel when both endpoints connect to the same two nodes.','Adding a parallel resistor decreases…','Equivalent resistance','Supply voltage for an ideal source','Current in unchanged branches',parallel)
def combination(n):
 a=3+n%6;b=4+n%7;c=5+n%8;v=8+n%10;r=b*c/(b+c);i=v/(a+r);vp=i*r
 return p(f'A {a} Ω resistor is in series with a parallel pair {b} Ω and {c} Ω, across {v} V. Find source current and both branch currents.',f'R_p=({b}×{c})/({b}+{c})={F(r)} Ω; R_total={F(a+r)} Ω.',f'I={v}/R_total={F(i)} A; voltage across parallel pair={F(vp)} V.',f'I_b={F(vp/b)} A; I_c={F(vp/c)} A.',check='Check sum of branch currents equals source current and both loop voltage sums equal source voltage.')
add('combination',C,'For combination circuits, identify which resistors have common nodes. Collapse a parallel group first, then add any series resistance. Find total current using the source voltage; expand the reduced circuit to recover each group voltage and branch current. Verify Kirchhoff’s junction and loop rules as independent checks.','Never apply total source voltage to a parallel group that is in series with another resistor.','What is conserved at a circuit junction?','Charge (sum currents in equals out)','Resistance','Voltage drop across all paths',combination)
simple('safety',C,'Household appliances are normally connected in parallel so each receives its rated supply voltage. Protective earth gives an alternative low-resistance path for fault current in suitable appliances; a circuit breaker or fuse interrupts excessive current, while a residual current device detects an imbalance between active and neutral currents. Student circuit work must use approved low-voltage equipment; mains work is for qualified personnel.','A fuse or breaker and residual current device protect against different fault conditions.','Why connect appliances in parallel?','Each receives the supply voltage independently','Each receives identical current','Resistance becomes zero','Explain why switching off one household appliance does not switch off other appliances.','Separate parallel branches permit independent operation.','Compare the protective roles of a fuse and an RCD.')
weeks={
(1,1):'units sigfig algebra uncertainty',
(1,2):'uncertainty uncertainty uncertainty graph',
(1,3):'vector vector vector motion',
(1,4):'motion motion graph motion',
(1,5):'motion fall graph portfolio:motion+graph',
(1,6):'force force force force',
(1,7):'force connected force+graph portfolio:force+graph',
(1,8):'friction friction+graph friction friction',
(1,9):'motion+force+friction test:motion+force+friction momentum impulse',
(2,1):'energy work work+energy work',
(2,2):'energy energy momentum momentum+energy',
(2,3):'thermal thermal thermal thermal+graph',
(2,4):'latent calorimetry portfolio:thermal+calorimetry calorimetry',
(2,5):'heattransfer momentum+thermal test:momentum+thermal force+energy+thermal',
(2,6):'motion+force momentum+energy thermal+latent exam:motion+energy+thermal',
(2,7):'exam:force+thermal+momentum graph force+energy+heattransfer motion+momentum+calorimetry',
(2,8):'feedback:motion+force force+motion energy+thermal feedback:uncertainty+graph+thermal',
(2,9):'uncertainty+graph uncertainty+graph algebra+energy motion+momentum+thermal',
(2,10):'wave wave wave wave+graph',
(2,11):'reflection refraction refraction reflection+graph',
(3,1):'interference interference standing standing',
(3,2):'pipe pipe+graph portfolio:pipe+graph wave+pipe+graph',
(3,3):'decay decay decay decay',
(3,4):'half half half+graph portfolio:half+graph',
(3,5):'dose dose decay+dose dose',
(3,6):'wave+half+dose test:wave+half+dose nuclear nuclear',
(3,7):'decay+nuclear nuclear nuclear nuclear',
(3,8):'nuclear nuclear nuclear+decay nuclear+half',
(3,9):'current current current current',
(3,10):'power ohm ohm ohm+graph',
(4,1):'ohm portfolio:ohm+graph series series',
(4,2):'parallel parallel combination combination',
(4,3):'safety nuclear+combination test:nuclear+combination wave+half+combination',
(4,4):'wave+half+nuclear ohm+combination motion+energy+combination exam:motion+wave+nuclear+combination',
(4,5):'exam:motion+wave+nuclear+combination decay+wave+current force+energy+combination nuclear+heattransfer+wave',
(4,6):'feedback:half+combination half+wave combination+force feedback:motion+energy+combination',
}
# Original calendar titles/IDs unchanged; retain topic-specific notes and diagrams from source.
cat=json.load(open('learnvault-2027/bundles/catalogue.json'))
out={}
for m in cat:
 if m['year']!=11:continue
 spec=weeks[m['term'],m['week']].split()[m['lesson']-1]
 mode,ks=spec.split(':',1) if ':' in spec else ('teach',spec);ks=ks.split('+')
 seed=m['term']*71+m['week']*17+m['lesson']*11
 used=set()
 def fresh(k,s):
  ref,body,trap,quiz,gen=packs[k]
  for i in range(200):
   z=gen(s+i)
   if z['question'] not in used:
    used.add(z['question']);return dict(z,topic=k)
  raise ValueError((k,m['id']))
 a,b,c,d,e,f=[fresh(ks[j%len(ks)],seed+j*13) for j in range(6)]
 qs=[]
 for k in dict.fromkeys(ks):
  quiz=packs[k][3]; order=list(range(3));random.Random(seed+len(qs)).shuffle(order)
  qs.append([quiz[0],[quiz[1][j] for j in order],order.index(0),quiz[3]])
 qs.append(['Which check is necessary in the first worked scenario?',[a['check'],'Ignore units and direction.','Assume the model has no limits.'],0,a['check']])
 out[m['id']]=dict(title=m['title'],mode=mode,keys=ks,focus=m['title']+'. Use the model, representation and relevant assumptions in the original lesson notes.',models=[dict(label=k,body=packs[k][1],trap=packs[k][2],ref=packs[k][0]) for k in dict.fromkeys(ks)],review=[qs[0][0],qs[0][1][qs[0][2]]],quizzes=qs,examples=[a,b],practice=[c,d,e],exam=f,refs=list(dict.fromkeys(packs[k][0] for k in ks)))
assert len(out)==144
for t in range(1,5):
 subset={k:v for k,v in out.items() if k.startswith(f'y11-t{t}-')}
 Path(f'quality-2027/year11-t{t}.json').write_text(json.dumps(subset,ensure_ascii=False,separators=(',',':')))
print('Year 11 lessons',len(out),'packs',len(packs),'modes',Counter(d['mode'] for d in out.values()))
